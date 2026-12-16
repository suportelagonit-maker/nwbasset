'use client';

import { useCallback, useEffect, useState } from 'react';

import { handleUnauthorizedClientResponse } from '@/lib/client-auth';

type Perfil = { perfil: string; permissoes: string[] };

const PERFIS: Record<string, { nome: string; quem: string; roteiro: string[] }> = {
  ADMIN_EMPRESA: {
    nome: 'Admin da empresa',
    quem: 'Cuida da empresa inteira: estrutura, bens, usuários e relatórios.',
    roteiro: [
      'Cadastrar um usuário e conferir quais perfis ele pode escolher',
      'Criar um local e tentar excluir um que tenha bens',
      'Abrir o Relatório BI e gerar o PDF',
    ],
  },
  GESTOR_PATRIMONIAL: {
    nome: 'Gestor patrimonial',
    quem: 'Opera o patrimônio no dia a dia: cadastra, transfere, dá baixa e abre inventário.',
    roteiro: [
      'Cadastrar um bem com foto tirada na hora',
      'Transferir esse bem para outro local',
      'Abrir um inventário e tratar uma divergência',
    ],
  },
  AUDITOR: {
    nome: 'Auditor',
    quem: 'Só consulta. É o perfil que a pessoa recebe ao entrar pela primeira vez.',
    roteiro: [
      'Ler uma etiqueta e ver a ficha do bem',
      'Abrir a Trilha de eventos e o Relatório BI',
      'Tentar editar um bem: o sistema deve recusar',
    ],
  },
  OPERADOR_INVENTARIO: {
    nome: 'Operador de inventário',
    quem: 'Conta os bens em campo, com o celular.',
    roteiro: [
      'Abrir um inventário e ler várias etiquetas seguidas',
      'Desligar a internet, ler mais uma e religar',
      'Finalizar a contagem e marcar uma divergência como tratada',
    ],
  },
};

const MODULOS: Array<[string, string]> = [
  ['bens', 'Bens e cadastros'],
  ['movimentacoes', 'Transferências e baixas'],
  ['inventarios', 'Inventários'],
  ['depreciacoes', 'Depreciação'],
  ['relatorios', 'Relatórios'],
  ['usuarios', 'Usuários'],
  ['auditoria', 'Trilha de eventos'],
];

const ACOES: Array<[string, string]> = [
  ['visualizar', 'vê'],
  ['criar', 'cria'],
  ['atualizar', 'altera'],
  ['excluir', 'exclui'],
];

export function nomeDoPerfil(perfil: string) {
  return PERFIS[perfil]?.nome ?? perfil;
}

async function chamar(metodo: 'GET' | 'POST' | 'DELETE', corpo?: object) {
  const resposta = await fetch('/api/auth/ver-como', {
    method: metodo,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(corpo ? { body: JSON.stringify(corpo) } : {}),
    cache: 'no-store',
  });
  const dados = (await resposta.json().catch(() => null)) as {
    data?: { atual?: string | null; perfis?: Perfil[] };
    message?: string;
  } | null;

  if (handleUnauthorizedClientResponse(resposta.status, dados?.message)) {
    return null;
  }
  if (!resposta.ok) {
    throw new Error(dados?.message ?? 'Não foi possível concluir. Tente de novo.');
  }
  return dados?.data ?? {};
}

/** Faixa fixa enquanto o "Ver como" está ligado, com a saída sempre à mão. */
export function FaixaVerComo({ perfil }: { perfil: string }) {
  const [saindo, setSaindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  return (
    <div role="status" className="faixa-ver-como">
      <span className="min-w-0">
        {erro ?? (
          <>
            Vendo como <b>{nomeDoPerfil(perfil)}</b>
          </>
        )}
      </span>
      <button
        type="button"
        disabled={saindo}
        onClick={async () => {
          setSaindo(true);
          try {
            if (await chamar('DELETE')) {
              window.location.assign('/ver-como');
            }
          } catch (falha) {
            setErro(falha instanceof Error ? falha.message : 'Não foi possível sair.');
            setSaindo(false);
          }
        }}
      >
        {saindo ? 'Saindo…' : 'Voltar ao meu perfil'}
      </button>
    </div>
  );
}

export default function VerComo({ empresaNome }: { empresaNome?: string | null }) {
  const [perfis, setPerfis] = useState<Perfil[]>([]);
  const [atual, setAtual] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [entrando, setEntrando] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    try {
      const dados = await chamar('GET');
      setPerfis(dados?.perfis ?? []);
      setAtual(dados?.atual ?? null);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível carregar os perfis.');
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => void carregar(), [carregar]);

  async function entrar(perfil: string) {
    setEntrando(perfil);
    setErro(null);
    try {
      if (await chamar('POST', { perfil })) {
        // Carga completa: menu, barra e dados precisam nascer com o novo perfil.
        window.location.assign('/dashboard/patrimonio');
      }
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível trocar de perfil.');
      setEntrando(null);
    }
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <section className="panel-surface rounded-[22px] p-4 md:p-6">
        <h1 className="text-[1.45rem] font-semibold text-[var(--ink)]">Ver como</h1>
        <p className="mt-2 max-w-[65ch] text-[14px] leading-6 text-[var(--muted)]">
          Use o sistema com o menu e as permissões de outro perfil{empresaNome ? ` em ${empresaNome}` : ''}. Vale só neste
          aparelho, até você voltar ou sair.
        </p>
        <p className="mt-2 max-w-[65ch] text-[14px] font-medium leading-6 text-[var(--ink)]">
          O que você cadastrar, alterar ou excluir é gravado de verdade, em seu nome.
        </p>
        {erro ? (
          <p role="alert" className="mt-3 text-[14px] font-medium text-[var(--rose)]">
            {erro}
          </p>
        ) : null}
      </section>

      {carregando ? <p className="px-2 text-[14px] text-[var(--muted)]">Carregando perfis…</p> : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {perfis.map(({ perfil, permissoes }) => {
          const info = PERFIS[perfil];
          return (
            <article key={perfil} className="panel-surface flex flex-col rounded-[22px] p-4 md:p-6">
              <h2 className="text-[1.1rem] font-semibold text-[var(--ink)]">{nomeDoPerfil(perfil)}</h2>
              <p className="mt-1 text-[14px] leading-6 text-[var(--muted)]">{info?.quem}</p>

              <dl className="mt-4 divide-y divide-[var(--line)] text-[13px]">
                {MODULOS.map(([modulo, rotulo]) => {
                  const acoes = ACOES.filter(([acao]) => permissoes.includes(`${modulo}.${acao}`)).map(([, texto]) => texto);
                  return (
                    <div key={modulo} className="flex justify-between gap-4 py-2">
                      <dt className="text-[var(--ink)]">{rotulo}</dt>
                      <dd className={acoes.length ? 'text-right font-medium text-[var(--ink)]' : 'text-right text-[var(--muted)]'}>
                        {acoes.length ? acoes.join(', ') : 'sem acesso'}
                      </dd>
                    </div>
                  );
                })}
              </dl>

              <h3 className="mt-4 text-[13px] font-semibold text-[var(--ink)]">O que testar</h3>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] leading-5 text-[var(--muted)]">
                {info?.roteiro.map((passo) => <li key={passo}>{passo}</li>)}
              </ul>

              <div className="mt-auto pt-5">
                <button
                  type="button"
                  className="admin-btn-primary w-full"
                  disabled={entrando !== null || atual === perfil}
                  onClick={() => void entrar(perfil)}
                >
                  {atual === perfil ? 'Você está neste perfil' : entrando === perfil ? 'Entrando…' : `Ver como ${nomeDoPerfil(perfil)}`}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
