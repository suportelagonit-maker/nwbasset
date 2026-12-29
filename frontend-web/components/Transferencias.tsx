'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

import BuscarPessoaNwb from '@/components/BuscarPessoaNwb';
import { chamar, emJson, Janela, mensagem, semAcento } from '@/components/JanelaMovimentacao';
import LeitorCodigo from '@/components/LeitorCodigo';
import ListaDeBens from '@/components/ListaDeBens';
import { BotaoPermitido, usePode } from '@/components/Permissoes';
import { AvisoRascunho, RascunhosPendentes } from '@/components/Rascunhos';
import { useEmpresaAtiva, useTrocarEmpresa } from '@/components/SeletorEmpresa';
import SystemConfirmDialog from '@/components/SystemConfirmDialog';
import SystemFeedbackStack from '@/components/SystemFeedbackStack';
import { useRascunho } from '@/hooks/use-rascunho';
import { buscarTudo } from '@/lib/buscar-tudo';
import { handleUnauthorizedClientResponse } from '@/lib/client-auth';
import { dataBr, enderecoNovoTermo, hoje, type BemParaMovimentar, type LugarDoBem, type PessoaParaMovimentar } from '@/lib/termos-entrega';

const URL_TRANSFERENCIAS = '/api/admin/transferencias-bens';

type Transferencia = {
  id: number;
  bem_patrimonial_id: number;
  empresa_id: number;
  destino_empresa_id: number;
  destino_responsavel_id: number | null;
  origem_responsavel_id: number | null;
  data_transferencia: string;
  motivo: string;
  observacoes: string | null;
  bem: { tombo: string | null; nome: string };
  origem: LugarDoBem;
  destino: LugarDoBem;
  muda_de_empresa: boolean;
};

type LocalDestino = { id: number; nome: string; filial_id: number; filial: string | null; unidade: string | null; departamento_id: number; departamento: string | null };
type Opcoes = {
  bens: BemParaMovimentar[];
  empresas: Array<{ id: number; nome: string }>;
  destino: { empresa_id: number; locais: LocalDestino[]; responsaveis: PessoaParaMovimentar[] };
};

type Form = { bens: string[]; empresa: string; setor: string; local: string; pessoa: string; data: string; motivo: string; observacoes: string };

const lugar = (lado: LugarDoBem, comEmpresa: boolean) => [comEmpresa ? lado.empresa : null, lado.setor, lado.local, lado.responsavel ?? 'sem responsável'].filter(Boolean).join(' · ');

function NovaTransferencia({ alvo, onFechar, onFeito }: { alvo: string; onFechar: () => void; onFeito: () => void }) {
  const { empresaId, nome: empresaNome } = useEmpresaAtiva();
  const trocarEmpresa = useTrocarEmpresa();
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null);
  const [form, setForm] = useState<Form>(() => ({
    bens: alvo === 'novo' ? [] : alvo.split('.'), empresa: String(empresaId ?? ''), setor: '', local: '', pessoa: '', data: hoje(), motivo: '', observacoes: '',
  }));
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [lendo, setLendo] = useState(false);
  const [buscandoPessoa, setBuscandoPessoa] = useState(false);
  const [feitas, setFeitas] = useState<Transferencia[] | null>(null);
  const rascunho = useRascunho({ escopo: 'transferencias', alvo, titulo: 'Nova transferência', ativo: feitas === null, dados: form, aplicar: setForm });
  const mudar = (dados: Partial<Form>) => { setErro(''); setForm((atual) => ({ ...atual, ...dados })); };

  useEffect(() => {
    let ativo = true;
    chamar<Opcoes>(`${URL_TRANSFERENCIAS}/opcoes?destino_empresa_id=${form.empresa}`)
      .then((dados) => { if (ativo) setOpcoes(dados); })
      .catch((falha) => { if (ativo) setErro(mensagem(falha)); });
    return () => { ativo = false; };
  }, [form.empresa]);

  const outraEmpresa = form.empresa !== String(empresaId ?? '');
  // Enquanto o destino novo carrega, não mostra os lugares da empresa anterior.
  const destino = opcoes && String(opcoes.destino.empresa_id) === form.empresa ? opcoes.destino : null;
  const nomeDestino = opcoes?.empresas.find((item) => String(item.id) === form.empresa)?.nome ?? '';
  const locais = destino?.locais ?? [];
  const variasFiliais = new Set(locais.map((item) => item.filial_id)).size > 1;
  const setores = [...new Map(locais.map((item) => [String(item.departamento_id), [item.departamento, variasFiliais ? item.filial : null].filter(Boolean).join(' - ')])).entries()]
    .sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
  const local = locais.find((item) => String(item.id) === form.local && String(item.departamento_id) === form.setor);
  const pessoa = destino?.responsaveis.find((item) => String(item.id) === form.pessoa);

  const preso = (bem: BemParaMovimentar) =>
    bem.termo?.status === 'EMITIDO' && (outraEmpresa || (form.pessoa !== '' && form.pessoa !== String(bem.responsavel_id)))
      ? `No termo ${bem.termo.numero}, que falta assinar. Assine ou cancele o termo antes.`
      : null;
  const escolhidos = (opcoes?.bens ?? []).filter((bem) => form.bens.includes(String(bem.id)) && !preso(bem));
  const falta = escolhidos.length === 0
    ? 'Escolha pelo menos um bem.'
    : form.setor && !local
      ? 'Escolha o local dentro do setor.'
      : !local && outraEmpresa
        ? 'Escolha o setor e o local de destino.'
        : !local && !pessoa
          ? 'Escolha o local ou a pessoa de destino.'
          : !form.motivo.trim()
            ? 'Escreva o motivo.'
            : '';

  async function lerEtiqueta(codigo: string) {
    setErro('');
    try {
      const bem = await chamar<{ id: number }>(`/api/admin/bens/por-etiqueta?codigo=${encodeURIComponent(codigo.trim().slice(0, 255))}`);
      setForm((atual) => (atual.bens.includes(String(bem.id)) ? atual : { ...atual, bens: [...atual.bens, String(bem.id)] }));
    } catch (falha) {
      setErro(mensagem(falha));
    }
  }

  async function salvar() {
    setSalvando(true);
    setErro('');
    try {
      const criadas = await chamar<Transferencia[]>(`${URL_TRANSFERENCIAS}/mover`, emJson('POST', {
        bens: escolhidos.map((bem) => bem.id),
        destino_empresa_id: Number(form.empresa),
        destino_local_id: local?.id ?? null,
        destino_responsavel_id: pessoa?.id ?? null,
        data_transferencia: form.data,
        motivo: form.motivo.trim(),
        observacoes: form.observacoes.trim() || null,
      }));
      rascunho.limpar();
      setFeitas(criadas);
      onFeito();
    } catch (falha) {
      setErro(mensagem(falha));
    } finally {
      setSalvando(false);
    }
  }

  function gerarTermo() {
    if (!feitas) return;
    const endereco = enderecoNovoTermo(feitas.map((item) => item.bem_patrimonial_id), feitas[0].destino_responsavel_id);
    if (!outraEmpresa) window.location.assign(endereco);
    else void trocarEmpresa(form.empresa, endereco).catch(() => setErro('Não foi possível abrir a outra empresa. Troque no topo da tela e emita o termo.'));
  }

  if (feitas) {
    const mudouPessoa = outraEmpresa || Boolean(pessoa);
    return (
      <Janela
        titulo={feitas.length === 1 ? 'Bem transferido' : `${feitas.length} bens transferidos`}
        onFechar={onFechar}
        erro={erro}
        rodape={mudouPessoa ? <button type="button" className="admin-btn-primary" onClick={gerarTermo}>{outraEmpresa ? `Gerar termo em ${nomeDestino}` : 'Gerar termo'}</button> : undefined}
      >
        <ul className="termo-bens termo-bens--ficha">
          {feitas.map((item) => (
            <li key={item.id}><b>{item.bem.nome} ({item.bem.tombo})</b><small>De {lugar(item.origem, item.muda_de_empresa)}</small><small>Para {lugar(item.destino, item.muda_de_empresa)}</small></li>
          ))}
        </ul>
        {mudouPessoa ? <p className="text-[14px] leading-6 text-[var(--ink)]">Agora gere o termo. Ele já abre com {feitas.length === 1 ? 'o bem' : 'os bens'}{feitas[0].destino.responsavel ? `, ${feitas[0].destino.responsavel}` : ''} e a transferência descrita.</p> : null}
      </Janela>
    );
  }

  return (
    <>
      <Janela
        titulo="Nova transferência"
        apoio="Escolha os bens e para onde vão. De onde saem, o sistema já sabe."
        onFechar={onFechar}
        aviso={<AvisoRascunho rascunho={rascunho} />}
        erro={erro}
        rodape={
          <>
            {opcoes && falta ? <p className="self-center text-[13px] text-[var(--muted)] max-md:!basis-full">{falta}</p> : null}
            <button type="button" className="admin-btn-primary" disabled={salvando || !destino || falta !== ''} onClick={() => void salvar()}>
              {salvando ? 'Transferindo...' : escolhidos.length > 1 ? `Transferir ${escolhidos.length} bens` : 'Transferir'}
            </button>
          </>
        }
      >
        <ListaDeBens
          bens={opcoes?.bens ?? null}
          carregando={!opcoes && !erro}
          marcados={new Set(escolhidos.map((bem) => String(bem.id)))}
          preso={preso}
          onAlternar={(bem) => mudar({ bens: form.bens.includes(String(bem.id)) ? form.bens.filter((id) => id !== String(bem.id)) : [...form.bens, String(bem.id)] })}
          acoes={<button type="button" className="admin-btn-secondary shrink-0" onClick={() => setLendo(true)}>Ler etiqueta</button>}
        />

        <section aria-label="Para onde vai" className="grid gap-3">
          <h4 className="text-[15px] font-semibold text-[var(--ink)]">Para onde vai</h4>
          <div className="grid gap-3 sm:grid-cols-2">
            {(opcoes?.empresas.length ?? 0) > 1 ? (
              <label className="admin-field sm:col-span-2">
                Empresa
                <select className="admin-select" value={form.empresa} onChange={(evento) => mudar({ empresa: evento.target.value, setor: '', local: '', pessoa: '' })}>
                  {opcoes?.empresas.map((item) => <option key={item.id} value={item.id}>{item.nome}{item.id === empresaId ? ' (a mesma)' : ''}</option>)}
                </select>
              </label>
            ) : null}
            <label className="admin-field">
              Setor
              <select className="admin-select" value={form.setor} onChange={(evento) => {
                const doSetor = locais.filter((item) => String(item.departamento_id) === evento.target.value);
                mudar({ setor: evento.target.value, local: doSetor.length === 1 ? String(doSetor[0].id) : '' });
              }}>
                <option value="">{outraEmpresa ? 'Selecione' : 'Continua onde está'}</option>
                {setores.map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
              </select>
            </label>
            <label className="admin-field">
              Local
              <select className="admin-select" value={form.local} disabled={!form.setor} onChange={(evento) => mudar({ local: evento.target.value })}>
                <option value="">{form.setor || outraEmpresa ? 'Selecione' : 'Continua onde está'}</option>
                {locais.filter((item) => String(item.departamento_id) === form.setor).map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
              </select>
            </label>
            <div className="admin-field sm:col-span-2">
              <label htmlFor="transferencia-pessoa">Quem fica responsável</label>
              <div className="flex flex-wrap gap-2">
                <select id="transferencia-pessoa" className="admin-select min-w-[180px] flex-1" value={form.pessoa} onChange={(evento) => mudar({ pessoa: evento.target.value })}>
                  <option value="">{outraEmpresa ? 'Ninguém por enquanto' : 'Continua com quem está'}</option>
                  {(destino?.responsaveis ?? []).map((item) => <option key={item.id} value={item.id}>{[item.nome, item.cargo ?? item.departamento].filter(Boolean).join(' - ')}</option>)}
                </select>
                {!outraEmpresa && locais.length > 0 ? <button type="button" className="admin-btn-secondary shrink-0" onClick={() => setBuscandoPessoa(true)}>Buscar no NWB System</button> : null}
              </div>
              {outraEmpresa ? <span className="text-[12px] leading-4 text-[var(--muted)]">Não está na lista? Cadastre a pessoa em Responsáveis, dentro de {nomeDestino}.</span> : null}
            </div>
          </div>
          {destino && locais.length === 0 ? <p className="text-[14px] leading-6 text-[var(--rose)]">{nomeDestino || 'Esta empresa'} ainda não tem local cadastrado. Cadastre um em Locais antes de transferir.</p> : null}
          {outraEmpresa ? (
            <p className="rounded-[14px] bg-[var(--nc-surface-elevated)] px-3.5 py-3 text-[14px] leading-6 text-[var(--ink)]">
              O bem sai do patrimônio de {empresaNome} e entra no de {nomeDestino}, com fotos, documentos e etiqueta. A depreciação dos meses anteriores fica em {empresaNome}. Veja com a contabilidade se é preciso documento de doação, cessão ou venda.
            </p>
          ) : null}
        </section>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="admin-field">Data da transferência<input type="date" className="admin-input" max={hoje()} value={form.data} onChange={(evento) => mudar({ data: evento.target.value })} /></label>
          <label className="admin-field">Motivo<input className="admin-input" maxLength={150} placeholder="Ex.: mudança de setor" value={form.motivo} onChange={(evento) => mudar({ motivo: evento.target.value })} /></label>
        </div>
        <label className="admin-field">Observações (opcional)<textarea className="admin-textarea" rows={2} maxLength={1000} value={form.observacoes} onChange={(evento) => mudar({ observacoes: evento.target.value })} /></label>
      </Janela>

      <LeitorCodigo aberto={lendo} onFechar={() => setLendo(false)} onLer={(codigo) => void lerEtiqueta(codigo)} confirmar={false} titulo="Ler etiqueta" descricao="Aponte a câmera para a etiqueta do bem que vai ser transferido." />
      {buscandoPessoa ? (
        <BuscarPessoaNwb
          filialId={String((local ?? locais[0]).filial_id)}
          departamentoId={String((local ?? locais[0]).departamento_id)}
          onFechar={() => setBuscandoPessoa(false)}
          onEscolher={(nova) => {
            const item = { id: nova.id, nome: nova.nome, cargo: (nova.cargo as string) ?? null, departamento: (nova.departamento_nome as string) ?? null, tem_cpf: Boolean(nova.cpf) };
            setOpcoes((atual) => atual && { ...atual, destino: { ...atual.destino, responsaveis: [...atual.destino.responsaveis.filter((outra) => outra.id !== nova.id), item].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) } });
            mudar({ pessoa: String(nova.id) });
            setBuscandoPessoa(false);
          }}
        />
      ) : null}
    </>
  );
}

function FichaTransferencia({ inicial, onFechar, onMudou }: { inicial: Transferencia; onFechar: () => void; onMudou: (texto: string) => void }) {
  const { empresaId, empresas } = useEmpresaAtiva();
  const pode = usePode();
  const [motivo, setMotivo] = useState(inicial.motivo);
  const [observacoes, setObservacoes] = useState(inicial.observacoes ?? '');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [desfazendo, setDesfazendo] = useState(false);
  const daqui = inicial.empresa_id === empresaId;
  const editavel = daqui && pode('movimentacoes.atualizar');
  const mudou = motivo.trim() !== inicial.motivo || observacoes.trim() !== (inicial.observacoes ?? '');
  const alcanca = !inicial.muda_de_empresa || [inicial.empresa_id, inicial.destino_empresa_id].every((id) => empresas.some((empresa) => empresa.id === id));

  async function fazer(acao: () => Promise<unknown>, texto: string) {
    setOcupado(true);
    setErro('');
    try {
      await acao();
      onMudou(texto);
    } catch (falha) {
      setErro(mensagem(falha));
      setOcupado(false);
    }
  }

  async function desfazer() {
    const resposta = await fetch(`${URL_TRANSFERENCIAS}/${inicial.id}`, { method: 'DELETE', headers: { Accept: 'application/json' } });
    const corpo = (await resposta.json().catch(() => null)) as { message?: string } | null;
    if (!resposta.ok) throw new Error(corpo?.message ?? 'Não foi possível desfazer.');
  }

  return (
    <>
      <Janela
        titulo={`${inicial.bem.nome} (${inicial.bem.tombo})`}
        apoio={`Transferido em ${dataBr(inicial.data_transferencia)}`}
        onFechar={onFechar}
        erro={erro}
        rodape={
          <>
            {pode('movimentacoes.excluir') && alcanca ? <button type="button" className="admin-btn-secondary" disabled={ocupado} onClick={() => setDesfazendo(true)}>Desfazer</button> : null}
            {pode('movimentacoes.criar') && inicial.destino_empresa_id === empresaId ? <a className="admin-btn-secondary" href={enderecoNovoTermo([inicial.bem_patrimonial_id], inicial.destino_responsavel_id)}>Gerar termo</a> : null}
            {editavel ? <button type="button" className="admin-btn-primary" disabled={ocupado || !mudou || !motivo.trim()} onClick={() => void fazer(() => chamar(`${URL_TRANSFERENCIAS}/${inicial.id}`, emJson('PUT', { motivo: motivo.trim(), observacoes: observacoes.trim() || null })), 'Transferência corrigida.')}>Salvar</button> : null}
          </>
        }
      >
        <dl className="transferencia-lados">
          {([['De', inicial.origem], ['Para', inicial.destino]] as const).map(([rotulo, lado]) => (
            <div key={rotulo}>
              <dt>{rotulo}</dt>
              <dd><b>{lado.empresa}</b><span>{[lado.filial, lado.setor].filter(Boolean).join(' · ')}</span><span>{lado.local}</span><span>{lado.responsavel ?? 'Sem responsável'}</span></dd>
            </div>
          ))}
        </dl>
        <label className="admin-field">Motivo<input className="admin-input" maxLength={150} readOnly={!editavel} value={motivo} onChange={(evento) => setMotivo(evento.target.value)} /></label>
        <label className="admin-field">Observações<textarea className="admin-textarea" rows={2} maxLength={1000} readOnly={!editavel} value={observacoes} onChange={(evento) => setObservacoes(evento.target.value)} /></label>
      </Janela>
      <SystemConfirmDialog
        open={desfazendo}
        title="Desfazer a transferência"
        description={`O registro é apagado. Se esta foi a última transferência do bem, ele volta para ${lugar(inicial.origem, inicial.muda_de_empresa)}.`}
        confirmLabel="Desfazer"
        onCancel={() => setDesfazendo(false)}
        onConfirm={() => { setDesfazendo(false); void fazer(desfazer, 'Transferência desfeita.'); }}
      />
    </>
  );
}

/** Transferências entre pessoas, setores, locais e empresas. */
export default function Transferencias() {
  const { empresaId } = useEmpresaAtiva();
  const [lista, setLista] = useState<Transferencia[] | null>(null);
  const [nova, setNova] = useState<string | null>(null);
  const [aberta, setAberta] = useState<Transferencia | null>(null);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [recado, setRecado] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const resposta = await buscarTudo(URL_TRANSFERENCIAS);
      const corpo = (await resposta.json().catch(() => null)) as { data?: Transferencia[]; message?: string } | null;
      if (handleUnauthorizedClientResponse(resposta.status, corpo?.message)) return;
      if (!resposta.ok) throw new Error(corpo?.message ?? 'Não foi possível carregar as transferências.');
      setLista(corpo?.data ?? []);
    } catch (falha) {
      setErro(mensagem(falha));
      setLista((atual) => atual ?? []);
    }
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  // "?bens=12", da ficha do bem, já abre com ele escolhido.
  useEffect(() => {
    const bens = (new URLSearchParams(window.location.search).get('bens') ?? '').split(',').filter((id) => /^\d+$/.test(id));
    if (bens.length > 0) {
      window.history.replaceState(null, '', window.location.pathname);
      setNova(bens.join('.'));
    }
  }, []);

  const palavras = semAcento(busca).split(/\s+/).filter(Boolean);
  const visiveis = useMemo(() => (lista ?? []).filter((item) => {
    const texto = semAcento([item.bem.tombo, item.bem.nome, item.motivo, ...Object.values(item.origem), ...Object.values(item.destino)].filter(Boolean).join(' '));
    return palavras.every((palavra) => texto.includes(palavra));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [lista, busca]);

  return (
    <>
      <SystemFeedbackStack error={erro} message={recado} onCloseError={() => setErro(null)} onCloseMessage={() => setRecado(null)} />
      <section className="panel-surface rounded-[22px] p-4 md:rounded-[28px] md:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">Transferências</p>
            <h2 className="mt-1.5 text-[1.6rem] font-semibold tracking-[-0.045em] text-[var(--ink)]">Bens que mudaram de lugar ou de pessoa</h2>
            <p className="mt-2.5 max-w-3xl text-[13px] leading-6 text-[var(--muted)]">Entre pessoas, setores, locais e empresas.</p>
          </div>
          <BotaoPermitido exige="movimentacoes.criar" type="button" className="admin-btn-primary" onClick={() => setNova('novo')}>Nova transferência</BotaoPermitido>
        </div>

        <RascunhosPendentes escopo="transferencias" oculto={nova !== null} onAbrir={setNova} />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <input type="search" className="admin-input !w-full sm:!w-[340px]" placeholder="Buscar por bem, pessoa ou local" aria-label="Buscar transferência" value={busca} onChange={(evento) => setBusca(evento.target.value)} />
          <p className="text-[13px] text-[var(--muted)]">{lista ? `${visiveis.length} ${visiveis.length === 1 ? 'transferência' : 'transferências'}` : ''}</p>
        </div>

        {lista === null ? <p className="mt-6 text-[14px] text-[var(--muted)]">Carregando...</p> : null}
        {lista !== null && visiveis.length === 0 ? <p className="mt-6 text-[14px] text-[var(--muted)]">{busca.trim() ? 'Nenhuma transferência encontrada.' : 'Nenhuma transferência ainda.'}</p> : null}

        <ul className="termos-lista">
          {visiveis.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => setAberta(item)}>
                <span className="min-w-0 flex-1">
                  <b>{item.bem.nome} ({item.bem.tombo})</b>
                  <small>De {lugar(item.origem, item.muda_de_empresa)}</small>
                  <small>Para {lugar(item.destino, item.muda_de_empresa)}</small>
                  <small>{dataBr(item.data_transferencia)} · {item.motivo}</small>
                </span>
                {item.muda_de_empresa ? <span className="termos-lista__situacao">{item.empresa_id === empresaId ? 'Saiu da empresa' : 'Veio de outra empresa'}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {nova !== null ? <NovaTransferencia key={nova} alvo={nova} onFechar={() => setNova(null)} onFeito={() => void carregar()} /> : null}
      {aberta ? <FichaTransferencia key={aberta.id} inicial={aberta} onFechar={() => setAberta(null)} onMudou={(texto) => { setAberta(null); setRecado(texto); void carregar(); }} /> : null}
    </>
  );
}
