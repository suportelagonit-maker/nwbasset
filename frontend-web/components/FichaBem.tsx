'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';

import { BotaoPermitido, usePode } from '@/components/Permissoes';
import { useEscapeToClose } from '@/hooks/use-escape-to-close';
import { enderecoNovoTermo } from '@/lib/termos-entrega';
import { formatarValor, moedaEstrangeira, simboloDaMoeda } from '@/lib/moeda';

type Registro = Record<string, unknown>;
type Arquivo = { id: number; url: string; nome_original?: string | null; tipo_documento?: string | null };
type Parcela = { competencia: string; valor_depreciacao: number; acumulado: number; valor_contabil: number };
type Cronograma = {
  depreciavel: boolean;
  motivo: string | null;
  regra: { vida_util_anos: number | null; taxa_anual_percentual: number | null };
  valor_aquisicao: number;
  valor_depreciavel: number;
  valor_residual: number;
  parcelas: Parcela[];
};

const DETALHES = '--- ESPECIFICACOES TECNICAS ---';
const ACENTOS: Record<string, string> = {
  'Memoria RAM': 'Memória RAM', 'Placa do veiculo': 'Placa do veículo', Combustivel: 'Combustível', Dimensoes: 'Dimensões', Potencia: 'Potência',
  Ergonomica: 'Ergonômica', 'Produto de informatica': 'Produto de informática', 'Produto de mobiliario': 'Produto de mobiliário',
  'Produto de utensilio': 'Produto de utensílio', 'Tipo de veiculo': 'Tipo de veículo',
};
const DOCUMENTOS: Record<string, string> = { NF_E: 'NF-e', NOTA_FISCAL: 'Nota fiscal', DANFE: 'Nota fiscal (DANFE)', XML: 'XML da nota', ORCAMENTO: 'Orçamento', GARANTIA: 'Garantia', TERMO_DOACAO: 'Termo de doação' };

const texto = (valor: unknown) => String(valor ?? '').trim();
const reais = (valor: unknown) => Number(valor ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dia = (valor: unknown) => texto(valor).slice(0, 10).split('-').reverse().join('/');
const mes = (valor: string) => valor.slice(0, 7).split('-').reverse().join('/');
const maiuscula = (valor: string) => valor.charAt(0).toUpperCase() + valor.slice(1);

function Fechar({ onClick, rotulo, className = '' }: { onClick: () => void; rotulo: string; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={rotulo} title="Fechar" className={`ficha-bem__x ${className}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="m6 6 12 12M18 6 6 18" />
      </svg>
    </button>
  );
}

function Grupo({ titulo, linhas }: { titulo: string; linhas: Array<[string, ReactNode]> }) {
  const preenchidas = linhas.filter(([, valor]) => Boolean(valor));
  if (preenchidas.length === 0) return null;
  return (
    <section>
      <h4>{titulo}</h4>
      <dl>
        {preenchidas.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Quanto o bem vale hoje e até quando deprecia, sem precisar ler a tabela mês a mês. */
function Depreciacao({ bemId, categoria }: { bemId: number; categoria: string }) {
  const pode = usePode();
  const [dados, setDados] = useState<Cronograma | null>(null);
  const [falha, setFalha] = useState<'sem-acesso' | 'erro' | null>(null);

  useEffect(() => {
    let ativo = true;
    setDados(null);
    setFalha(null);
    fetch(`/api/admin/bens/${bemId}/cronograma-depreciacao?base_regra=fiscal`, { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then(async (resposta) => {
        const corpo = (await resposta.json().catch(() => null)) as { data?: Cronograma } | null;
        if (!ativo) return;
        if (resposta.ok && corpo?.data) setDados(corpo.data);
        else setFalha(resposta.status === 403 ? 'sem-acesso' : 'erro');
      })
      .catch(() => ativo && setFalha('erro'));
    return () => {
      ativo = false;
    };
  }, [bemId]);

  if (falha === 'sem-acesso') return null;

  const semRegra = /vida [uú]til/i.test(dados?.motivo ?? '');
  let conteudo: ReactNode;
  if (falha) {
    conteudo = <p className="ficha-bem__nota">Não foi possível calcular agora. Confira a internet e abra a ficha de novo.</p>;
  } else if (!dados) {
    conteudo = <p className="ficha-bem__nota">Calculando…</p>;
  } else if (semRegra) {
    conteudo = (
      <>
        <p className="ficha-bem__nota">
          Ainda sem cálculo: falta a regra de depreciação de <b>{categoria || 'este tipo de bem'}</b>. A contabilidade informa a vida útil, e todos os bens desse tipo passam a ser calculados.
        </p>
        {pode('depreciacoes.criar') ? (
          <Link href="/dashboard/modulos/depreciacoes" prefetch={false} className="admin-btn-secondary">
            Cadastrar a regra
          </Link>
        ) : null}
      </>
    );
  } else if (!dados.depreciavel || dados.parcelas.length === 0) {
    conteudo = <p className="ficha-bem__nota">{dados.motivo ?? 'Este bem não perde valor com o tempo.'}</p>;
  } else {
    // Só conta mês completo, como na apuração: o mês corrente ainda não fechou.
    const agora = new Date();
    const mesAtual = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}`;
    const passadas = dados.parcelas.filter((parcela) => parcela.competencia.slice(0, 7) < mesAtual);
    const ultima = passadas[passadas.length - 1];
    const final = dados.parcelas[dados.parcelas.length - 1];
    const acumulado = ultima?.acumulado ?? 0;
    const percentual = dados.valor_depreciavel > 0 ? Math.min(100, (acumulado / dados.valor_depreciavel) * 100) : 0;
    const acabou = passadas.length === dados.parcelas.length;
    const proxima = dados.parcelas[passadas.length];

    conteudo = (
      <>
        <p className="ficha-bem__valor">
          <span>Vale hoje</span>
          <b>{reais(ultima?.valor_contabil ?? dados.valor_aquisicao)}</b>
        </p>
        <div className="ficha-bem__barra" role="img" aria-label={`${Math.round(percentual)}% depreciado`}>
          <span style={{ width: `${percentual}%` }} />
        </div>
        <p className="ficha-bem__nota">
          {acabou
            ? 'Já depreciou tudo.'
            : passadas.length === 0
              ? `Começa a depreciar em ${mes(dados.parcelas[0].competencia)}.`
              : `Já perdeu ${reais(acumulado)} (${percentual.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%) em ${passadas.length} ${passadas.length === 1 ? 'mês' : 'meses'}.`}
        </p>
        <dl>
          {proxima ? <div><dt>Perde por mês</dt><dd>{reais(proxima.valor_depreciacao)}</dd></div> : null}
          <div><dt>Vida útil</dt><dd>{dados.regra.vida_util_anos} anos</dd></div>
          <div><dt>Deprecia até</dt><dd>{mes(final.competencia)}</dd></div>
          <div><dt>Valor no final</dt><dd>{reais(final.valor_contabil)}</dd></div>
        </dl>
      </>
    );
  }

  return (
    <section className="ficha-bem__depreciacao">
      <h4>Depreciação</h4>
      {conteudo}
      {dados?.depreciavel ? (
        <Link href={`/dashboard/bens/${bemId}/depreciacao`} prefetch={false} className="admin-btn-secondary">
          Ver mês a mês
        </Link>
      ) : null}
    </section>
  );
}

/** Ficha do bem: foto grande, dados e depreciação. Só consulta. */
export default function FichaBem({
  bem,
  rotulo,
  onFechar,
  onEditar,
  onDuplicar,
}: {
  bem: Registro;
  /** Nome do registro ligado ao bem (local, responsável, filial...). */
  rotulo: (lista: string, id: unknown) => string;
  onFechar: () => void;
  onEditar: () => void;
  onDuplicar?: () => void;
}) {
  const fotos = (Array.isArray(bem.imagens) ? bem.imagens : []) as Arquivo[];
  const documentos = (Array.isArray(bem.documentos) ? bem.documentos : []) as Arquivo[];
  const pode = usePode();
  const [atual, setAtual] = useState(0);
  const [ampliada, setAmpliada] = useState(false);
  const foto = fotos[atual] ?? fotos[0];

  useEscapeToClose(true, () => (ampliada ? setAmpliada(false) : onFechar()));
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = anterior;
    };
  }, []);

  const [descricao, tecnicos = ''] = texto(bem.descricao).split(DETALHES);
  const especificacoes = tecnicos
    .split(/\r?\n/)
    .map((linha) => linha.split(/:(.*)/))
    .filter((partes) => partes.length > 1)
    .map(([nome, valor]): [string, ReactNode] => [ACENTOS[nome.trim()] ?? nome.trim(), valor.trim().replace('BI_VOLTS', 'Bi Volts')]);
  const ligado = (lista: string, id: unknown) => (id ? rotulo(lista, id) : '');
  const doacao = bem.forma_aquisicao === 'DOACAO_RECEBIDA';
  const situacao = maiuscula(texto(bem.status_bem));
  const nome = texto(bem.nome);
  const termo = bem.termo as { id: number; numero: string; status: string } | null | undefined;

  return (
    <div className="admin-modal-overlay">
      <div role="dialog" aria-modal="true" aria-label={`Ficha do bem ${nome}`} className="panel-surface admin-modal-shell ficha-bem">
        <header className="ficha-bem__topo">
          <div>
            <h3>{nome}</h3>
            <p>
              Tombo {texto(bem.numero_tombo) || 'não informado'}
              <span className={`ficha-bem__situacao ${bem.status_bem === 'ativo' ? '' : 'ficha-bem__situacao--outra'}`}>{situacao}</span>
            </p>
          </div>
          <Fechar onClick={onFechar} rotulo="Fechar a ficha" />
        </header>

        <div className="admin-modal-content ficha-bem__corpo">
          <div className="ficha-bem__fotos">
            {foto ? (
              <button type="button" className="ficha-bem__foto" onClick={() => setAmpliada(true)} aria-label="Ver a foto inteira">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={foto.url} alt={nome} />
              </button>
            ) : (
              <div className="ficha-bem__foto ficha-bem__foto--vazia">Sem foto. Toque em Editar para incluir.</div>
            )}
            {fotos.length > 1 ? (
              <div className="ficha-bem__miniaturas">
                {fotos.map((item, indice) => (
                  <button key={item.id} type="button" aria-label={`Foto ${indice + 1} de ${fotos.length}`} aria-pressed={indice === atual} onClick={() => setAtual(indice)}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={item.url} alt="" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="ficha-bem__dados">
            <Grupo
              titulo="O bem"
              linhas={[
                ['Tipo', texto(bem.categoria)],
                ['Marca', texto(bem.marca)],
                ['Modelo', texto(bem.modelo)],
                ['Número de série', texto(bem.numero_serie)],
                ['Conservação', maiuscula(texto(bem.estado_conservacao))],
                ...especificacoes,
              ]}
            />
            <Grupo
              titulo="Onde está"
              linhas={[
                ['Local', ligado('locais', bem.local_id)],
                ['Responsável', ligado('responsaveis', bem.responsavel_id) || 'Sem responsável'],
                [
                  'Termo de entrega',
                  termo ? (
                    <Link key="termo" href={`/dashboard/modulos/termos-entrega?termo=${termo.id}`} prefetch={false} className="text-[var(--accent-deep)] underline underline-offset-2">
                      {termo.numero}{termo.status === 'EMITIDO' ? ' (falta assinar)' : ''}
                    </Link>
                  ) : null,
                ],
                ['Departamento', ligado('departamentos', bem.departamento_id)],
                ['Unidade', ligado('unidades', bem.unidade_administrativa_id)],
                ['Filial', ligado('filiais', bem.filial_id)],
              ]}
            />
            {pode('movimentacoes.criar') && bem.status_bem !== 'baixado' ? (
              <div className="flex flex-wrap gap-2">
                <Link href={`/dashboard/modulos/transferencias-bens?bens=${bem.id}`} prefetch={false} className="admin-btn-secondary">Transferir</Link>
                {termo ? null : <Link href={enderecoNovoTermo([Number(bem.id)], Number(bem.responsavel_id) || null)} prefetch={false} className="admin-btn-secondary">Gerar termo</Link>}
              </div>
            ) : null}
            <Grupo
              titulo={doacao ? 'Doação recebida' : 'Compra'}
              linhas={[
                [doacao ? 'Valor estimado' : 'Valor pago', reais(bem.valor_aquisicao)],
                [
                  'Na moeda da compra',
                  moedaEstrangeira(bem.moeda)
                    ? `${simboloDaMoeda(bem.moeda)} ${formatarValor(texto(bem.valor_moeda))} (cotação ${formatarValor(texto(bem.cotacao), 6)})`
                    : '',
                ],
                ['Quem doou', doacao ? texto(bem.doador) : ''],
                ['Data', dia(bem.data_aquisicao)],
                ['Início de uso', dia(bem.data_inicio_uso)],
                ['Conta contábil', texto(bem.conta_contabil)],
                ['Centro de custo', texto(bem.centro_custo)],
              ]}
            />
            <Depreciacao bemId={Number(bem.id)} categoria={texto(bem.categoria)} />
            {descricao.trim() && descricao.trim() !== nome ? (
              <section>
                <h4>Observações</h4>
                <p className="ficha-bem__nota whitespace-pre-line">{descricao.trim()}</p>
              </section>
            ) : null}
            {documentos.length > 0 ? (
              <section>
                <h4>Documentos</h4>
                <ul>
                  {documentos.map((item) => (
                    <li key={item.id}>
                      <a href={item.url} target="_blank" rel="noreferrer">
                        <b>{DOCUMENTOS[texto(item.tipo_documento)] ?? (texto(item.tipo_documento) || 'Documento')}</b>
                        <small>{texto(item.nome_original)}</small>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        </div>

        <footer className="ficha-bem__acoes">
          {onDuplicar ? (
            <BotaoPermitido exige="bens.criar" type="button" className="admin-btn-secondary" onClick={onDuplicar}>Duplicar</BotaoPermitido>
          ) : null}
          <BotaoPermitido exige="bens.atualizar" type="button" className="admin-btn-primary" onClick={onEditar}>Editar</BotaoPermitido>
        </footer>
      </div>

      {ampliada && foto ? (
        <div className="ficha-bem__ampliada" role="dialog" aria-modal="true" aria-label="Foto inteira" onClick={() => setAmpliada(false)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={foto.url} alt={nome} />
          <Fechar onClick={() => setAmpliada(false)} rotulo="Fechar a foto" />
        </div>
      ) : null}
    </div>
  );
}
