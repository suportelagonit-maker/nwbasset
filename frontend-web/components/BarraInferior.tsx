'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';

import InstalarApp from '@/components/InstalarApp';
import { useEscapeToClose } from '@/hooks/use-escape-to-close';
import { isAdminNavItemActive, navegacaoPermitida } from '@/lib/admin-navigation';
import { iconeDaTela } from '@/lib/icones-menu';

/**
 * Navegação do celular: os quatro destinos do dia a dia ao alcance do polegar
 * e, no centro, a câmera. O resto do sistema fica em "Mais".
 *
 * Só aparece abaixo de 768px, onde a casca troca a lateral pela gaveta. Os
 * itens seguem as permissões da pessoa, como o menu.
 */
type Props = {
  permissoes: string[] | null;
  podeVerComo: boolean;
  podeTrocarEmpresa: boolean;
  userName?: string | null;
  empresaNome?: string | null;
};

const IconeMais = iconeDaTela('tipos-bens');
const PRINCIPAIS = ['dashboard', 'bens', 'inventarios'];

function IconeEtiqueta() {
  return (
    <svg aria-hidden="true" className="h-[26px] w-[26px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
      <path d="M3 8V6a2 2 0 0 1 2-2h2M17 4h2a2 2 0 0 1 2 2v2M21 16v2a2 2 0 0 1-2 2h-2M7 20H5a2 2 0 0 1-2-2v-2" />
      <path d="M7 9v6M10 9v6M13 9v6M17 9v6" />
    </svg>
  );
}

export default function BarraInferior({ permissoes, podeVerComo, podeTrocarEmpresa, userName, empresaNome }: Props) {
  const pathname = usePathname() ?? '';
  const [aberto, setAberto] = useState(false);
  const secoes = useMemo(() => navegacaoPermitida(permissoes), [permissoes]);
  const itens = useMemo(() => secoes.flatMap((secao) => secao.items), [secoes]);
  const item = (chave: string) => itens.find((candidato) => candidato.key === chave);

  useEscapeToClose(aberto, () => setAberto(false));

  useEffect(() => setAberto(false), [pathname]);

  useEffect(() => {
    if (!aberto) {
      return;
    }
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = anterior;
    };
  }, [aberto]);

  const noInventario = pathname.startsWith('/dashboard/inventario/');
  const estaEm = (chave: string) => {
    const alvo = item(chave);
    return Boolean(alvo && isAdminNavItemActive(pathname, alvo.href)) || (chave === 'inventarios' && noInventario);
  };
  const emMais = !PRINCIPAIS.some(estaEm) && pathname !== '/dashboard/ler';

  const botao = (chave: string, rotulo: string) => {
    const alvo = item(chave);
    if (!alvo) {
      return null;
    }
    const ativo = estaEm(chave) && !aberto;
    const Icone = iconeDaTela(chave);
    return (
      <Link
        key={chave}
        href={alvo.href}
        prefetch={false}
        aria-current={ativo ? 'page' : undefined}
        className={`barra-inferior__item ${ativo ? 'barra-inferior__item--ativo' : ''}`}
      >
        <Icone />
        <span>{rotulo}</span>
      </Link>
    );
  };

  const linhaConta = 'flex min-h-[48px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium text-[var(--ink)]';

  return (
    <div className="md:hidden">
      {aberto ? (
        <>
          <div className="fixed inset-0 z-[68] bg-[rgba(15,23,42,0.4)]" onClick={() => setAberto(false)} aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Todas as telas"
            className="mobile-sheet fixed inset-x-0 z-[69] flex max-h-[calc(100dvh-110px)] flex-col rounded-t-[26px] border border-b-0 border-[var(--line)] bg-[var(--nc-card)]"
          >
            <div className="flex shrink-0 items-center justify-between px-5 pb-2 pt-4">
              <div className="min-w-0">
                <h2 className="text-[1.15rem] font-semibold text-[var(--ink)]">Todas as telas</h2>
                <p className="truncate text-[12px] text-[var(--muted)]">
                  {[userName, empresaNome].filter(Boolean).join(' · ')}
                </p>
              </div>
              <button type="button" onClick={() => setAberto(false)} className="admin-btn-secondary shrink-0">
                Fechar
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-5 pt-2">
              {secoes.map((secao) => (
                <section key={secao.key}>
                  <p className="px-1 text-[12px] font-semibold text-[var(--muted)]">{secao.label}</p>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {secao.items.map((alvo) => {
                      const Icone = iconeDaTela(alvo.key);
                      return (
                      <Link
                        key={alvo.key}
                        href={alvo.href}
                        prefetch={false}
                        onClick={() => setAberto(false)}
                        className="flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-[18px] border border-[var(--line)] px-1.5 py-2.5 text-center text-[var(--ink)] [&>svg]:h-5 [&>svg]:w-5 [&>svg]:text-[var(--accent-deep)]"
                      >
                        <Icone />
                        <span className="line-clamp-2 text-[12px] font-medium leading-[1.2]">{alvo.label}</span>
                      </Link>
                      );
                    })}
                  </div>
                </section>
              ))}

              <section>
                <p className="px-1 text-[12px] font-semibold text-[var(--muted)]">Conta e aplicativo</p>
                <div className="mt-2 divide-y divide-[var(--line)] overflow-hidden rounded-[18px] border border-[var(--line)]">
                  <InstalarApp />
                  {podeVerComo ? (
                    <Link href="/ver-como" prefetch={false} className={linhaConta}>
                      Ver como outro perfil
                    </Link>
                  ) : null}
                  {podeTrocarEmpresa ? (
                    <a href="/selecionar-empresa?trocar=1" className={linhaConta}>
                      Trocar de empresa
                    </a>
                  ) : null}
                  <Link href="/perfil" prefetch={false} className={linhaConta}>
                    Meu perfil e avisos
                  </Link>
                  <Link href="/ajuda" prefetch={false} className={linhaConta}>
                    Central de Ajuda
                  </Link>
                  <form action="/api/auth/logout" method="post">
                    <button type="submit" className={`${linhaConta} text-[var(--rose)]`}>
                      Sair
                    </button>
                  </form>
                </div>
              </section>
            </div>
          </div>
        </>
      ) : null}

      <nav aria-label="Navegação principal" className="barra-inferior">
        {botao('dashboard', 'Início')}
        {botao('bens', 'Bens')}
        {item('bens') ? (
          <Link href="/dashboard/ler" prefetch={false} className="barra-inferior__ler" aria-label="Ler etiqueta">
            <span className="barra-inferior__ler-botao">
              <IconeEtiqueta />
            </span>
            <span>Ler</span>
          </Link>
        ) : null}
        {botao('inventarios', 'Inventário')}
        <button
          type="button"
          onClick={() => setAberto((atual) => !atual)}
          aria-expanded={aberto}
          className={`barra-inferior__item ${aberto || emMais ? 'barra-inferior__item--ativo' : ''}`}
        >
          <IconeMais />
          <span>Mais</span>
        </button>
      </nav>
    </div>
  );
}
