'use client';

/* A casca do NWB Asset = AppShell do NC Design System (@nwb/ui).
 *
 * Substitui AdminFrame/AdminSidebar/AdminTopbar/MobileBottomNav: a barra
 * superior (troca de sistema, busca, tema sol/lua, menu da pessoa), a lateral
 * recolhivel e a gaveta no celular passam a ser as do DS. O NWB Asset navega
 * por ROTA: cada item tem href real e `onNavigate` empurra a rota; o item ativo
 * sai do pathname. A lateral do AppShell 0.22 nao recolhe: no computador ela
 * fica escondida (globals.css) e vale o MenuLateral. */

import { useMemo, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  AppShell,
  CASA_NWB,
  type ShellNavSection,
  type ShellProduct,
} from '@nwb/ui';
import MenuLateral from '@/components/MenuLateral';
import SeletorEmpresa from '@/components/SeletorEmpresa';
import { adminNavigation, navegacaoPermitida, type AdminNavSection } from '@/lib/admin-navigation';
import { iconeDaTela } from '@/lib/icones-menu';

export const CODIGO_NWB_ASSET = 'nwb-asset';

/** Grupos do menu -> secoes do AppShell (busca e gaveta). */
function secoesDeNavegacao(grupos: AdminNavSection[]): ShellNavSection[] {
  return grupos.map((grupo) => ({
    title: grupo.label,
    items: grupo.items.map((item) => ({
      id: item.key,
      label: item.label,
      href: item.href,
      icon: iconeDaTela(item.key),
    })),
  }));
}

/** Item ativo: o de href mais longo que prefixa o pathname atual. */
function itemAtivo(pathname: string): string | undefined {
  // A contagem em campo e parte do inventario, embora more em outro endereco.
  if (pathname.startsWith('/dashboard/inventario/')) {
    return 'inventarios';
  }
  let melhor: { id: string; tamanho: number } | undefined;
  for (const secao of adminNavigation) {
    for (const item of secao.items) {
      if (pathname === item.href || pathname.startsWith(item.href + '/')) {
        if (!melhor || item.href.length > melhor.tamanho) {
          melhor = { id: item.key, tamanho: item.href.length };
        }
      }
    }
  }
  return melhor?.id;
}

export default function CascaNwbAsset({
  userName,
  userEmail,
  userImage,
  sistemas,
  empresaNome,
  podeTrocarEmpresa,
  podePermissoes,
  podeVerComo,
  permissoes = null,
  children,
}: {
  userName?: string | null;
  userEmail?: string | null;
  userImage?: string | null;
  sistemas?: string[];
  empresaNome?: string | null;
  podeTrocarEmpresa?: boolean;
  podePermissoes?: boolean;
  podeVerComo?: boolean;
  permissoes?: string[] | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname() ?? '';

  const grupos = useMemo(() => navegacaoPermitida(permissoes), [permissoes]);
  const secoes = useMemo(() => secoesDeNavegacao(grupos), [grupos]);
  const ativo = useMemo(() => itemAtivo(pathname), [pathname]);

  // O catalogo do @nwb/ui 0.22 ainda nao tem o NWB Asset, entao montamos o
  // produto a mao (produtosNWB validaria contra o catalogo e lancaria erro).
  // Sem a claim `sistemas`, o seletor mostra so o NWB Asset. `sistemas` fica
  // reservado para quando o catalogo do DS incluir o produto.
  void sistemas;
  const produto: ShellProduct = {
    code: CODIGO_NWB_ASSET,
    name: 'NWB Asset',
    description: 'Controle patrimonial',
    href: '/dashboard/patrimonio',
    iconSrc: '/nwb-asset.svg?v=2',
    sections: secoes,
  };
  const products = [produto];
  const shortcuts: ShellProduct[] = [];

  const usuario = userName
    ? { name: userName, email: userEmail ?? undefined, imageSrc: userImage ?? undefined }
    : undefined;

  return (
    <AppShell
      home={CASA_NWB}
      products={products}
      shortcuts={shortcuts}
      current={CODIGO_NWB_ASSET}
      activeItem={ativo}
      user={usuario}
      actions={<SeletorEmpresa className="seletor-empresa--topo" />}
      userMenu={
        <div className="grid gap-0.5 p-1 text-[13px]">
          {empresaNome ? (
            <div className="px-2 py-1.5 text-[11px] text-[var(--muted)]">
              Empresa: <b className="text-[var(--ink)]">{empresaNome}</b>
            </div>
          ) : null}
          <a href="/perfil" className="rounded-lg px-2 py-1.5 hover:bg-[var(--nc-surface-interactive)]">
            Meu perfil
          </a>
          {podePermissoes ? (
            <a href="/permissoes" className="rounded-lg px-2 py-1.5 hover:bg-[var(--nc-surface-interactive)]">
              Permissões
            </a>
          ) : null}
          {podeVerComo ? (
            <a href="/ver-como" className="rounded-lg px-2 py-1.5 hover:bg-[var(--nc-surface-interactive)]">
              Ver como outro perfil
            </a>
          ) : null}
          <a href="/ajuda" className="rounded-lg px-2 py-1.5 hover:bg-[var(--nc-surface-interactive)]">
            Central de Ajuda
          </a>
          {podeTrocarEmpresa ? (
            <a href="/selecionar-empresa?trocar=1" className="rounded-lg px-2 py-1.5 hover:bg-[var(--nc-surface-interactive)]">
              Trocar de empresa
            </a>
          ) : null}
          <form action="/api/auth/logout" method="post">
            <button
              type="submit"
              className="w-full rounded-lg px-2 py-1.5 text-left text-[var(--rose)] hover:bg-[var(--nc-surface-interactive)]"
            >
              Sair
            </button>
          </form>
        </div>
      }
      searchPlaceholder="Buscar tela do NWB Asset…"
      onNavigate={(href) => router.push(href)}
    >
      <div className="casca-com-menu">
        <MenuLateral grupos={grupos} itemAtivo={ativo} pathname={pathname} />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </AppShell>
  );
}
