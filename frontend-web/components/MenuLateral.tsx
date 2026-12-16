'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  cn,
} from '@nwb/ui';
import { ChevronDownIcon } from '@nwb/icons/react';

import type { AdminNavSection } from '@/lib/admin-navigation';
import { iconeDaTela, iconeDoGrupo } from '@/lib/icones-menu';

// Cabe o nome mais comprido do menu sem cortar.
const LARGURA = { '--sidebar-largura': '288px' } as CSSProperties;

type Props = { grupos: AdminNavSection[]; itemAtivo?: string; pathname: string };

/**
 * Menu do computador, no padrão do NC Edu: recolhido, mostra um ícone por
 * grupo; ao passar o mouse (ou chegar pelo teclado) abre por cima da página,
 * sem empurrar o conteúdo, e recolhe sozinho ao sair ou ao escolher uma tela.
 *
 * Só um grupo fica aberto por vez, o da tela atual: assim o menu cabe na tela
 * sem rolar. No celular vale a barra inferior.
 */
export default function MenuLateral({ grupos, itemAtivo, pathname }: Props) {
  const [aberto, setAberto] = useState(false);
  const grupoAtual = grupos.find((grupo) => grupo.items.some((item) => item.key === itemAtivo))?.key ?? null;
  const [grupoAberto, setGrupoAberto] = useState<string | null>(grupoAtual);
  const espera = useRef<number | undefined>(undefined);

  // A pequena espera evita que o menu pisque quando o mouse só passa por ele.
  function abrirDepois(abrir: boolean, ms: number) {
    window.clearTimeout(espera.current);
    espera.current = window.setTimeout(() => setAberto(abrir), ms);
  }

  useEffect(() => () => window.clearTimeout(espera.current), []);

  useEffect(() => {
    window.clearTimeout(espera.current);
    setAberto(false);
    setGrupoAberto(grupoAtual);
  }, [pathname, grupoAtual]);

  return (
    <SidebarProvider open={aberto} onOpenChange={setAberto} className="menu-lateral-vaga" style={LARGURA}>
      <Sidebar
        aria-label="Menu do NWB Asset"
        collapsible="icon"
        className="menu-lateral"
        onMouseEnter={() => abrirDepois(true, 120)}
        onMouseLeave={() => {
          abrirDepois(false, 250);
          setGrupoAberto(grupoAtual);
        }}
        onFocus={(evento) => {
          // Só pelo teclado: o clique do mouse também dá foco e reabriria o menu.
          if (evento.target.matches(':focus-visible')) {
            abrirDepois(true, 0);
          }
        }}
        onBlur={(evento) => {
          if (!evento.currentTarget.contains(evento.relatedTarget as Node | null)) {
            abrirDepois(false, 0);
          }
        }}
        onKeyDown={(evento) => {
          if (evento.key === 'Escape') {
            abrirDepois(false, 0);
          }
        }}
      >
        <SidebarContent className="menu-lateral-conteudo">
          {grupos.map((grupo) => {
            const Icone = iconeDoGrupo(grupo.key);
            const ativo = grupo.key === grupoAtual;

            // Grupo de uma tela só é a própria tela: abrir uma lista de um item seria um clique à toa.
            if (grupo.items.length === 1) {
              const tela = grupo.items[0];
              return (
                <SidebarGroup key={grupo.key}>
                  <SidebarMenuButton asChild isActive={ativo}>
                    <Link href={tela.href} prefetch={false} title={aberto ? undefined : tela.label}>
                      <Icone />
                      <span>{tela.label}</span>
                    </Link>
                  </SidebarMenuButton>
                </SidebarGroup>
              );
            }

            const expandido = aberto && grupoAberto === grupo.key;

            return (
              <SidebarGroup key={grupo.key}>
                <Collapsible open={expandido} onOpenChange={(abrir) => setGrupoAberto(abrir ? grupo.key : null)}>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      isActive={ativo && !expandido}
                      aria-current={undefined}
                      onClick={(evento) => {
                        // Toque em tela sensível, com o menu recolhido: abre já no grupo.
                        if (!aberto) {
                          evento.preventDefault();
                          setGrupoAberto(grupo.key);
                          abrirDepois(true, 0);
                        }
                      }}
                    >
                      <Icone />
                      <span className="flex-1">{grupo.label}</span>
                      <ChevronDownIcon aria-hidden="true" className={cn('menu-lateral-seta', !expandido && '-rotate-90')} />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenu className="menu-lateral-telas">
                      {grupo.items.map((item) => {
                        const IconeTela = iconeDaTela(item.key);
                        return (
                          <SidebarMenuItem key={item.key}>
                            <SidebarMenuButton asChild isActive={item.key === itemAtivo}>
                              <Link href={item.href} prefetch={false}>
                                <IconeTela />
                                <span>{item.label}</span>
                              </Link>
                            </SidebarMenuButton>
                          </SidebarMenuItem>
                        );
                      })}
                    </SidebarMenu>
                  </CollapsibleContent>
                </Collapsible>
              </SidebarGroup>
            );
          })}
        </SidebarContent>
      </Sidebar>
    </SidebarProvider>
  );
}
