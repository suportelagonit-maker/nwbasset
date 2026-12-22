'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { BotaoPermitido, usePode } from '@/components/Permissoes';
import QrAssinatura from '@/components/QrAssinatura';
import { AvisoRascunho, RascunhosPendentes } from '@/components/Rascunhos';
import SystemFeedbackStack from '@/components/SystemFeedbackStack';
import { useEscapeToClose } from '@/hooks/use-escape-to-close';
import { useRascunho } from '@/hooks/use-rascunho';
import { buscarTudo } from '@/lib/buscar-tudo';
import { handleUnauthorizedClientResponse } from '@/lib/client-auth';
import { enviar } from '@/lib/enviar';
import { reduzirFoto } from '@/lib/reduzir-foto';
import { dataBr, dataHoraBr, hoje, SAIDA_DO_TERMO, SITUACAO_TERMO, type OpcoesTermo, type Termo } from '@/lib/termos-entrega';

const URL_TERMOS = '/api/admin/termos-entrega';
const semAcento = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

async function chamar<T>(url: string, opcoes?: RequestInit): Promise<T> {
  const resposta = opcoes ? await enviar(url, opcoes) : await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
  const corpo = (await resposta.json().catch(() => null)) as { data?: T; message?: string; errors?: Record<string, string[]> } | null;

  if (handleUnauthorizedClientResponse(resposta.status, corpo?.message)) {
    throw new Error('Sessão expirada.');
  }
  if (!resposta.ok || corpo?.data === undefined) {
    throw new Error(Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.message ?? 'Não foi possível concluir.');
  }
  return corpo.data;
}

const emJson = (metodo: string, dados: unknown): RequestInit => ({
  method: metodo,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify(dados),
});

const mensagem = (falha: unknown) => (falha instanceof Error ? falha.message : 'Não foi possível concluir.');

function Janela({ titulo, apoio, onFechar, rodape, children, aviso, erro }: {
  titulo: string; apoio?: string; onFechar: () => void; rodape?: ReactNode; children: ReactNode; aviso?: ReactNode; erro?: string;
}) {
  useEscapeToClose(true, onFechar);
  return (
    <div className="admin-modal-overlay">
      <div role="dialog" aria-modal="true" aria-label={titulo} className="panel-surface admin-modal-shell admin-modal-shell--md rounded-[24px] p-4 md:p-5">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div className="min-w-0">
            <h3 className="admin-modal-title">{titulo}</h3>
            {apoio ? <p className="admin-modal-copy">{apoio}</p> : null}
          </div>
          <button type="button" className="admin-btn-secondary shrink-0" onClick={onFechar}>Fechar</button>
        </div>
        {aviso}
        <div className="admin-modal-content mt-3 grid content-start gap-4 pr-1">{children}</div>
        {erro ? <p role="alert" className="mt-3 text-[14px] font-medium text-[var(--rose)]">{erro}</p> : null}
        {rodape ? <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-[var(--line)] pt-3 max-md:[&>*]:flex-1">{rodape}</div> : null}
      </div>
    </div>
  );
}

type FormTermo = {
  responsavel_id: string;
  data_entrega: string;
  uso_exclusivo: boolean;
  uso_descricao: string;
  observacoes: string;
  /** Bem escolhido -> acessórios que vão junto. */
  itens: Record<string, string>;
};

const formVazio = (): FormTermo => ({ responsavel_id: '', data_entrega: hoje(), uso_exclusivo: true, uso_descricao: '', observacoes: '', itens: {} });

function NovoTermo({ onFechar, onCriado }: { onFechar: () => void; onCriado: (termo: Termo) => void }) {
  const [opcoes, setOpcoes] = useState<OpcoesTermo | null>(null);
  const [form, setForm] = useState<FormTermo>(formVazio);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);
  const rascunho = useRascunho({ escopo: 'termos-entrega', alvo: 'novo', titulo: 'Novo termo de entrega', ativo: true, dados: form, aplicar: setForm });

  useEffect(() => {
    chamar<OpcoesTermo>(`${URL_TERMOS}/opcoes`).then(setOpcoes).catch((falha) => setErro(mensagem(falha)));
  }, []);

  const livres = useMemo(() => new Set((opcoes?.bens ?? []).filter((bem) => !bem.termo).map((bem) => String(bem.id))), [opcoes]);
  // Bem que entrou em outro termo enquanto o rascunho esperava deixa de valer.
  const escolhidos = Object.keys(form.itens).filter((id) => livres.has(id));
  const pessoa = opcoes?.responsaveis.find((item) => String(item.id) === form.responsavel_id);
  const termosDaBusca = semAcento(busca).split(/\s+/).filter(Boolean);
  const visiveis = (opcoes?.bens ?? []).filter((bem) => {
    const texto = semAcento([bem.tombo, bem.nome, bem.detalhe, bem.serie, bem.local, bem.responsavel, bem.termo?.responsavel].filter(Boolean).join(' '));
    return termosDaBusca.every((termo) => texto.includes(termo));
  });
  const mudar = (dados: Partial<FormTermo>) => { setErro(''); setForm((atual) => ({ ...atual, ...dados })); };

  function alternar(id: string) {
    const itens = { ...form.itens };
    if (id in itens) delete itens[id];
    else itens[id] = '';
    mudar({ itens });
  }

  async function salvar() {
    setSalvando(true);
    setErro('');
    try {
      const termo = await chamar<Termo>(URL_TERMOS, emJson('POST', {
        ...form,
        responsavel_id: Number(form.responsavel_id),
        itens: escolhidos.map((id) => ({ bem_patrimonial_id: Number(id), acessorios: form.itens[id].trim() || null })),
      }));
      rascunho.limpar();
      onCriado(termo);
    } catch (falha) {
      setErro(mensagem(falha));
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Janela
      titulo="Novo termo de entrega"
      apoio="Escolha quem recebe e os bens. Depois é só assinar, no celular ou no papel."
      onFechar={onFechar}
      aviso={<AvisoRascunho rascunho={rascunho} />}
      erro={erro}
      rodape={
        <button type="button" className="admin-btn-primary" disabled={salvando || !pessoa || escolhidos.length === 0 || (!form.uso_exclusivo && !form.uso_descricao.trim())} onClick={() => void salvar()}>
          {salvando ? 'Criando...' : escolhidos.length > 1 ? `Criar termo com ${escolhidos.length} bens` : 'Criar termo'}
        </button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="admin-field">
          Quem recebe
          <select className="admin-select" value={form.responsavel_id} onChange={(evento) => mudar({ responsavel_id: evento.target.value })}>
            <option value="">Selecione</option>
            {(opcoes?.responsaveis ?? []).map((item) => (
              <option key={item.id} value={item.id}>{[item.nome, item.cargo ?? item.departamento].filter(Boolean).join(' - ')}</option>
            ))}
          </select>
          {pessoa && !pessoa.tem_cpf ? <span className="text-[12px] leading-4 text-[var(--rose)]">Sem CPF no cadastro: sairá uma linha para preencher à mão.</span> : null}
        </label>
        <label className="admin-field">
          Data da entrega
          <input type="date" className="admin-input" value={form.data_entrega} onChange={(evento) => mudar({ data_entrega: evento.target.value })} />
        </label>
      </div>

      <section aria-label="Bens do termo">
        <div className="flex items-baseline justify-between gap-3">
          <h4 className="text-[15px] font-semibold text-[var(--ink)]">Bens</h4>
          <p className="text-[13px] text-[var(--muted)]">{escolhidos.length === 1 ? '1 escolhido' : `${escolhidos.length} escolhidos`}</p>
        </div>
        <input type="search" className="admin-input mt-2" placeholder="Buscar por nome, tombo ou sala" aria-label="Buscar bem" value={busca} onChange={(evento) => setBusca(evento.target.value)} />
        <ul className="termo-bens">
          {visiveis.map((bem) => {
            const id = String(bem.id);
            const marcado = id in form.itens && !bem.termo;
            return (
              <li key={bem.id} className={bem.termo ? 'termo-bens__preso' : marcado ? 'termo-bens__marcado' : ''}>
                <label>
                  <input type="checkbox" checked={marcado} disabled={Boolean(bem.termo)} onChange={() => alternar(id)} />
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {bem.foto ? <img src={bem.foto} alt="" loading="lazy" /> : <span className="termo-bens__sem-foto" aria-hidden="true" />}
                  <span className="min-w-0 flex-1">
                    <b>{bem.nome}</b>
                    <small>{[bem.tombo, bem.detalhe, bem.serie ? `Série ${bem.serie}` : ''].filter(Boolean).join(' · ')}</small>
                    <small>
                      {bem.termo
                        ? `No termo ${bem.termo.numero}, com ${bem.termo.responsavel}. ${bem.termo.status === 'EMITIDO' ? 'Para liberar, cancele o termo.' : 'Para liberar, transfira ou registre a devolução.'}`
                        : [bem.local, bem.responsavel ? `hoje com ${bem.responsavel}` : 'sem responsável'].filter(Boolean).join(' · ')}
                    </small>
                  </span>
                </label>
                {marcado ? (
                  <input
                    className="admin-input"
                    placeholder="Acessórios e observações: fonte, cabo, capa, riscos..."
                    aria-label={`Acessórios de ${bem.nome} ${bem.tombo ?? ''}`}
                    maxLength={300}
                    value={form.itens[id]}
                    onChange={(evento) => mudar({ itens: { ...form.itens, [id]: evento.target.value } })}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
        {!opcoes && !erro ? <p className="mt-3 text-[14px] text-[var(--muted)]">Carregando os bens...</p> : null}
        {opcoes && visiveis.length === 0 ? <p className="mt-3 text-[14px] text-[var(--muted)]">Nenhum bem encontrado.</p> : null}
      </section>

      <fieldset className="grid gap-2 text-[14px] text-[var(--ink)]">
        <legend className="mb-1 text-[15px] font-semibold">Só essa pessoa vai usar?</legend>
        <label className="flex min-h-[36px] items-center gap-3"><input type="radio" name="uso" checked={form.uso_exclusivo} onChange={() => mudar({ uso_exclusivo: true })} /> Sim, uso exclusivo</label>
        <label className="flex min-h-[36px] items-center gap-3"><input type="radio" name="uso" checked={!form.uso_exclusivo} onChange={() => mudar({ uso_exclusivo: false })} /> Não, outras pessoas também usam</label>
        {!form.uso_exclusivo ? (
          <input className="admin-input" placeholder="Quem vai usar e para quê" aria-label="Quem vai usar e para quê" maxLength={500} value={form.uso_descricao} onChange={(evento) => mudar({ uso_descricao: evento.target.value })} />
        ) : null}
      </fieldset>

      <label className="admin-field">
        Observações (opcional)
        <textarea className="admin-textarea" rows={2} maxLength={1000} value={form.observacoes} onChange={(evento) => mudar({ observacoes: evento.target.value })} />
      </label>
    </Janela>
  );
}

function FichaTermo({ inicial, onFechar, onMudou }: { inicial: Termo; onFechar: () => void; onMudou: (texto?: string) => void }) {
  const pode = usePode();
  const [termo, setTermo] = useState(inicial);
  const [modo, setModo] = useState<'ver' | 'devolver' | 'cancelar'>('ver');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [devolucao, setDevolucao] = useState<{ data: string; recebido: string; itens: Record<number, string> }>({ data: hoje(), recebido: '', itens: {} });
  const [link, setLink] = useState<{ endereco: string; expira_em: string } | null>(null);
  const ativos = termo.itens.filter((item) => !item.liberado_em);
  const imprimir = `/patrimonio/termo/${termo.id}`;

  // Enquanto o QR Code está na tela, vê se a pessoa já assinou no celular dela.
  useEffect(() => {
    if (!link) return;
    const relogio = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      chamar<Termo>(`${URL_TERMOS}/${termo.id}`).then((atual) => {
        if (atual.status === 'EMITIDO') return;
        setLink(null);
        setTermo(atual);
        onMudou(`${atual.responsavel} assinou o termo ${atual.numero}. Os bens estão no nome dessa pessoa.`);
      }).catch(() => undefined);
    }, 4000);
    return () => window.clearInterval(relogio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link, termo.id]);

  async function abrirQr() {
    setOcupado(true);
    setErro('');
    try {
      const novo = await chamar<{ codigo: string; expira_em: string }>(`${URL_TERMOS}/${termo.id}/link`, emJson('POST', {}));
      setLink({ endereco: `${window.location.origin}/assinar/${novo.codigo}`, expira_em: novo.expira_em });
    } catch (falha) {
      setErro(mensagem(falha));
    } finally {
      setOcupado(false);
    }
  }

  async function fazer(acao: () => Promise<Termo>, texto: string) {
    setOcupado(true);
    setErro('');
    try {
      setTermo(await acao());
      setModo('ver');
      onMudou(texto);
    } catch (falha) {
      setErro(mensagem(falha));
    } finally {
      setOcupado(false);
    }
  }

  async function anexar(arquivo: File | undefined) {
    if (!arquivo) return;
    const dados = new FormData();
    dados.append('arquivo', await reduzirFoto(arquivo));
    await fazer(
      () => chamar<Termo>(`${URL_TERMOS}/${termo.id}/assinado`, { method: 'POST', headers: { Accept: 'application/json' }, body: dados }),
      termo.status === 'EMITIDO' ? `Termo ${termo.numero} assinado. Os bens estão no nome de ${termo.responsavel}.` : 'Arquivo guardado no termo.',
    );
  }

  const devolvidos = Object.entries(devolucao.itens);
  const rodape =
    link ? (
      <button type="button" className="admin-btn-secondary" onClick={() => setLink(null)}>Voltar ao termo</button>
    ) : modo === 'devolver' ? (
      <>
        <button type="button" className="admin-btn-secondary" onClick={() => setModo('ver')}>Voltar</button>
        <button
          type="button"
          className="admin-btn-primary"
          disabled={ocupado || devolvidos.length === 0 || !devolucao.recebido.trim() || devolvidos.some(([, estado]) => !estado.trim())}
          onClick={() => void fazer(() => chamar<Termo>(`${URL_TERMOS}/${termo.id}/devolucao`, emJson('POST', {
            data_devolucao: devolucao.data, recebido_por: devolucao.recebido, itens: devolvidos.map(([id, estado]) => ({ id: Number(id), estado })),
          })), 'Devolução registrada. Os bens já podem entrar em outro termo.')}
        >
          Registrar devolução
        </button>
      </>
    ) : modo === 'cancelar' ? (
      <>
        <button type="button" className="admin-btn-secondary" onClick={() => setModo('ver')}>Voltar</button>
        <button type="button" className="admin-btn-primary" disabled={ocupado || motivo.trim().length < 3} onClick={() => void fazer(() => chamar<Termo>(`${URL_TERMOS}/${termo.id}/cancelar`, emJson('POST', { motivo })), `Termo ${termo.numero} cancelado. Os bens foram liberados.`)}>
          Cancelar o termo
        </button>
      </>
    ) : (
      <>
        {pode('movimentacoes.criar') && termo.status === 'EMITIDO' ? <button type="button" className="admin-btn-secondary" onClick={() => setModo('cancelar')}>Cancelar termo</button> : null}
        {pode('movimentacoes.criar') && termo.status === 'ASSINADO' ? <button type="button" className="admin-btn-secondary" onClick={() => setModo('devolver')}>Registrar devolução</button> : null}
        {termo.status !== 'CANCELADO' ? <a href={imprimir} target="_blank" rel="noreferrer" className={termo.status === 'EMITIDO' ? 'admin-btn-secondary' : 'admin-btn-primary'}>Imprimir 2 vias</a> : null}
      </>
    );

  return (
    <Janela titulo={`Termo ${termo.numero}`} apoio={`${termo.responsavel} · entrega em ${dataBr(termo.data_entrega)}`} onFechar={onFechar} rodape={rodape} erro={erro}>
      {link ? (
        <QrAssinatura endereco={link.endereco} nome={termo.responsavel} expiraEm={link.expira_em} />
      ) : modo === 'ver' ? (
        <>
          <p className="text-[14px] leading-6 text-[var(--ink)]">
            {termo.status === 'EMITIDO'
              ? 'Falta assinar: pelo celular da pessoa, ou no papel. Depois disso os bens passam para o nome dela.'
              : termo.status === 'ASSINADO'
                ? termo.pelo_celular && termo.assinado_em ? `Assinado pelo celular em ${dataHoraBr(termo.assinado_em)}.` : `Assinado no papel e guardado em ${dataBr(termo.assinado_em)}.`
                : termo.status === 'ENCERRADO'
                  ? 'Nenhum bem deste termo continua com a pessoa.'
                  : `Cancelado: ${termo.motivo_cancelamento ?? ''}`}
          </p>
          <ul className="termo-bens termo-bens--ficha">
            {termo.itens.map((item) => (
              <li key={item.id} className={item.liberado_em ? 'termo-bens__preso' : ''}>
                <b>{item.nome}</b>
                <small>{[item.tombo, [item.marca, item.modelo].filter(Boolean).join(' '), item.serie ? `Série ${item.serie}` : '', item.local].filter(Boolean).join(' · ')}</small>
                {item.acessorios ? <small>Vai junto: {item.acessorios}</small> : null}
                {item.liberado_motivo ? (
                  <small><b>{SAIDA_DO_TERMO[item.liberado_motivo]}</b> em {dataBr(item.liberado_em)}{item.estado_devolucao ? `. Estado: ${item.estado_devolucao}. Recebido por ${item.recebido_por}` : ''}</small>
                ) : null}
              </li>
            ))}
          </ul>
          {termo.arquivos.length > 0 ? (
            <div className="grid gap-2">
              <h4 className="text-[15px] font-semibold text-[var(--ink)]">Via assinada</h4>
              {termo.arquivos.map((arquivo) => (
                <a key={arquivo.id} href={`${URL_TERMOS}/${termo.id}/arquivos/${arquivo.id}`} target="_blank" rel="noreferrer" className="admin-btn-secondary w-full">
                  Abrir {arquivo.nome.length > 34 ? 'arquivo' : arquivo.nome} ({dataBr(arquivo.enviado_em)})
                </a>
              ))}
            </div>
          ) : null}
          {pode('movimentacoes.criar') && termo.status === 'EMITIDO' ? (
            <button type="button" className="admin-btn-primary" disabled={ocupado} onClick={() => void abrirQr()}>Assinar pelo celular (QR Code)</button>
          ) : null}
          {pode('movimentacoes.criar') && termo.status !== 'CANCELADO' && !termo.pelo_celular ? (
            <label className="admin-btn-secondary cursor-pointer">
              {ocupado ? 'Enviando...' : termo.status === 'EMITIDO' ? 'Assinou no papel: enviar foto ou PDF' : 'Enviar outra foto ou PDF'}
              <input type="file" accept="image/*,application/pdf" className="sr-only" disabled={ocupado} onChange={(evento) => { void anexar(evento.target.files?.[0]); evento.target.value = ''; }} />
            </label>
          ) : null}
        </>
      ) : modo === 'devolver' ? (
        <>
          <p className="text-[14px] text-[var(--muted)]">Marque o que voltou e em que estado. O que não voltou continua no termo.</p>
          <ul className="termo-bens">
            {ativos.map((item) => {
              const marcado = item.id in devolucao.itens;
              return (
                <li key={item.id} className={marcado ? 'termo-bens__marcado' : ''}>
                  <label>
                    <input type="checkbox" checked={marcado} onChange={() => setDevolucao((atual) => {
                      const itens = { ...atual.itens };
                      if (item.id in itens) delete itens[item.id];
                      else itens[item.id] = 'Bom estado, completo';
                      return { ...atual, itens };
                    })} />
                    <span className="min-w-0 flex-1"><b>{item.nome}</b><small>{[item.tombo, item.acessorios ? `foi com: ${item.acessorios}` : ''].filter(Boolean).join(' · ')}</small></span>
                  </label>
                  {marcado ? <input className="admin-input" aria-label={`Estado de ${item.nome} ${item.tombo ?? ''} na devolução`} maxLength={300} value={devolucao.itens[item.id]} onChange={(evento) => setDevolucao((atual) => ({ ...atual, itens: { ...atual.itens, [item.id]: evento.target.value } }))} /> : null}
                </li>
              );
            })}
          </ul>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="admin-field">Data da devolução<input type="date" className="admin-input" value={devolucao.data} onChange={(evento) => setDevolucao((atual) => ({ ...atual, data: evento.target.value }))} /></label>
            <label className="admin-field">Quem recebeu de volta<input className="admin-input" maxLength={150} value={devolucao.recebido} onChange={(evento) => setDevolucao((atual) => ({ ...atual, recebido: evento.target.value }))} /></label>
          </div>
        </>
      ) : (
        <label className="admin-field">Por que cancelar?<textarea className="admin-textarea" rows={3} maxLength={500} value={motivo} onChange={(evento) => setMotivo(evento.target.value)} /></label>
      )}
    </Janela>
  );
}

function TextoDoTermo({ onFechar, onSalvo }: { onFechar: () => void; onSalvo: () => void }) {
  const [modelo, setModelo] = useState<{ texto: string; padrao: string } | null>(null);
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState('');

  useEffect(() => {
    chamar<{ texto: string; padrao: string }>(`${URL_TERMOS}/modelo`).then((dados) => { setModelo(dados); setTexto(dados.texto); }).catch((falha) => setErro(mensagem(falha)));
  }, []);

  return (
    <Janela
      titulo="Texto do termo"
      apoio="Vale para os próximos termos desta empresa. Os já emitidos não mudam."
      onFechar={onFechar}
      erro={erro}
      rodape={
        <>
          <button type="button" className="admin-btn-secondary" disabled={!modelo} onClick={() => setTexto(modelo?.padrao ?? '')}>Voltar ao texto padrão</button>
          <button type="button" className="admin-btn-primary" disabled={!modelo || texto.trim().length < 50} onClick={() => { void chamar(`${URL_TERMOS}/modelo`, emJson('PUT', { texto })).then(onSalvo).catch((falha) => setErro(mensagem(falha))); }}>Salvar texto</button>
        </>
      }
    >
      <p className="text-[14px] leading-6 text-[var(--muted)]"><b className="text-[var(--ink)]">{'{empresa}'}</b> é trocado pelo nome da empresa. Peça ao jurídico para revisar antes de usar.</p>
      <textarea className="admin-textarea" rows={16} maxLength={8000} aria-label="Texto do termo" value={texto} onChange={(evento) => setTexto(evento.target.value)} />
    </Janela>
  );
}

/** Termos de responsabilidade pela guarda e uso de bens. */
export default function TermosEntrega() {
  const [termos, setTermos] = useState<Termo[] | null>(null);
  const [aberto, setAberto] = useState<Termo | 'novo' | 'texto' | null>(null);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [recado, setRecado] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const resposta = await buscarTudo(URL_TERMOS);
      const corpo = (await resposta.json().catch(() => null)) as { data?: Termo[]; message?: string } | null;
      if (handleUnauthorizedClientResponse(resposta.status, corpo?.message)) return;
      if (!resposta.ok) throw new Error(corpo?.message ?? 'Não foi possível carregar os termos.');
      setTermos(corpo?.data ?? []);
    } catch (falha) {
      setErro(mensagem(falha));
      setTermos((atual) => atual ?? []);
    }
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  // "?termo=12", da ficha do bem, abre direto.
  useEffect(() => {
    const pedido = Number(new URLSearchParams(window.location.search).get('termo'));
    if (pedido && termos) {
      const achado = termos.find((termo) => termo.id === pedido);
      window.history.replaceState(null, '', window.location.pathname);
      if (achado) setAberto(achado);
    }
  }, [termos]);

  const palavras = semAcento(busca).split(/\s+/).filter(Boolean);
  const lista = (termos ?? []).filter((termo) => {
    const texto = semAcento([termo.numero, termo.responsavel, SITUACAO_TERMO[termo.status], ...termo.itens.flatMap((item) => [item.tombo, item.nome])].filter(Boolean).join(' '));
    return palavras.every((palavra) => texto.includes(palavra));
  });

  return (
    <>
      <SystemFeedbackStack error={erro} message={recado} onCloseError={() => setErro(null)} onCloseMessage={() => setRecado(null)} />
      <section className="panel-surface rounded-[22px] p-4 md:rounded-[28px] md:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">Termos de entrega</p>
            <h2 className="mt-1.5 text-[1.6rem] font-semibold tracking-[-0.045em] text-[var(--ink)]">Responsabilidade por quem recebe os bens</h2>
            <p className="mt-2.5 max-w-3xl text-[13px] leading-6 text-[var(--muted)]">Cada bem fica em um termo por vez.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <BotaoPermitido exige="movimentacoes.criar" type="button" className="admin-btn-primary" onClick={() => setAberto('novo')}>Novo termo</BotaoPermitido>
            <BotaoPermitido exige="movimentacoes.atualizar" type="button" className="admin-btn-secondary" onClick={() => setAberto('texto')}>Texto do termo</BotaoPermitido>
          </div>
        </div>

        <RascunhosPendentes escopo="termos-entrega" oculto={aberto !== null} onAbrir={() => setAberto('novo')} />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <input type="search" className="admin-input !w-full sm:!w-[340px]" placeholder="Buscar por pessoa, bem ou número" aria-label="Buscar termo" value={busca} onChange={(evento) => setBusca(evento.target.value)} />
          <p className="text-[13px] text-[var(--muted)]">{termos ? `${lista.length} ${lista.length === 1 ? 'termo' : 'termos'}` : ''}</p>
        </div>

        {termos === null ? <p className="mt-6 text-[14px] text-[var(--muted)]">Carregando...</p> : null}
        {termos !== null && lista.length === 0 ? (
          <p className="mt-6 text-[14px] text-[var(--muted)]">{busca.trim() ? 'Nenhum termo encontrado.' : 'Nenhum termo ainda. Toque em Novo termo para entregar bens a alguém.'}</p>
        ) : null}

        <ul className="termos-lista">
          {lista.map((termo) => {
            const nomes = termo.itens.map((item) => `${item.nome} (${item.tombo})`);
            return (
              <li key={termo.id}>
                <button type="button" onClick={() => setAberto(termo)}>
                  <span className="min-w-0 flex-1">
                    <b>{termo.responsavel}</b>
                    <small>{termo.numero} · {dataBr(termo.data_entrega)} · {termo.itens.length} {termo.itens.length === 1 ? 'bem' : 'bens'}</small>
                    <small>{nomes.slice(0, 3).join(', ')}{nomes.length > 3 ? ` e mais ${nomes.length - 3}` : ''}</small>
                  </span>
                  <span className={`termos-lista__situacao termos-lista__situacao--${termo.status.toLowerCase()}`}>{SITUACAO_TERMO[termo.status]}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {aberto === 'novo' ? (
        <NovoTermo onFechar={() => setAberto(null)} onCriado={(termo) => { setAberto(termo); setRecado(`Termo ${termo.numero} criado. Agora é só assinar.`); void carregar(); }} />
      ) : aberto === 'texto' ? (
        <TextoDoTermo onFechar={() => setAberto(null)} onSalvo={() => { setAberto(null); setRecado('Texto do termo salvo.'); }} />
      ) : aberto ? (
        <FichaTermo key={aberto.id} inicial={aberto} onFechar={() => setAberto(null)} onMudou={(texto) => { if (texto) setRecado(texto); void carregar(); }} />
      ) : null}
    </>
  );
}
