/* Ícones do menu, usados pela barra lateral, pela busca e pela barra do celular.
 *
 * Vêm do NC Icons; os que ele ainda não tem são desenhados aqui com o mesmo
 * traço (1,75) e a mesma grade (24), como no NC Edu. Um ícone por tela, sem
 * repetir: no menu recolhido é só por ele que a pessoa se orienta. */

import type { ComponentType, ReactNode } from 'react';
import {
  ChartBarIcon,
  CheckCircleIcon,
  ClockIcon,
  DocumentIcon,
  DownloadIcon,
  HomeIcon,
  LockIcon,
  UserIcon,
  UsersIcon,
  WarningIcon,
} from '@nwb/icons/react';

export type IconeMenu = ComponentType<{ className?: string }>;

function desenhar(tracos: ReactNode): IconeMenu {
  function IconeProprio({ className }: { className?: string }) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className={className}
      >
        {tracos}
      </svg>
    );
  }
  return IconeProprio;
}

const Predio = desenhar(
  <>
    <path d="M4 21V5l8-3 8 3v16" />
    <path d="M9 21v-5h6v5M8 9h1M15 9h1M8 13h1M15 13h1" />
  </>,
);
const Loja = desenhar(
  <>
    <path d="M4 10v10h16V10" />
    <path d="M3 10 5 4h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0Z" />
    <path d="M10 20v-5h4v5" />
  </>,
);
const Organograma = desenhar(
  <>
    <rect x="9" y="3" width="6" height="5" rx="1" />
    <rect x="3" y="16" width="6" height="5" rx="1" />
    <rect x="15" y="16" width="6" height="5" rx="1" />
    <path d="M12 8v4M6 16v-4h12v4" />
  </>,
);
const Pasta = desenhar(
  <>
    <rect x="3" y="7" width="18" height="13" rx="2" />
    <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18M12 12v2" />
  </>,
);
const Pino = desenhar(
  <>
    <path d="M12 21c4-4.5 7-7.6 7-11a7 7 0 0 0-14 0c0 3.4 3 6.5 7 11Z" />
    <circle cx="12" cy="10" r="2.5" />
  </>,
);
const Cubo = desenhar(
  <>
    <path d="M12 2.5 21 7v10l-9 4.5L3 17V7Z" />
    <path d="m3 7 9 4.5L21 7M12 11.5v10" />
  </>,
);
const Grade = desenhar(
  <>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </>,
);
const Camadas = desenhar(
  <>
    <path d="m12 3 9 5-9 5-9-5Z" />
    <path d="m3 12.5 9 5 9-5M3 17l9 5 9-5" />
  </>,
);
const Etiqueta = desenhar(
  <>
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <path d="M14 14h3v3M21 14v.01M17 21h4v-4M14 21v-3" />
  </>,
);
const Prancheta = desenhar(
  <>
    <rect x="5" y="4" width="14" height="17" rx="2" />
    <path d="M9 4V3a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1M9 13l2 2 4-4" />
  </>,
);
const Tendencia = desenhar(
  <>
    <path d="m3 7 6 6 4-4 8 8" />
    <path d="M21 11v6h-6" />
  </>,
);
const Setas = desenhar(<path d="M4 8h14l-3-3M20 16H6l3 3" />);
const Caixa = desenhar(
  <>
    <rect x="3" y="4" width="18" height="4" rx="1" />
    <path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4" />
  </>,
);
const Contrato = desenhar(
  <>
    <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9Z" />
    <path d="M14 3v6h6M8 10h2M8 16c1.5-2.5 2.5-2.5 3 0 .4 1.3 1.5 1 2.5 0h2.5" />
  </>,
);
const Lupa = desenhar(
  <>
    <path d="M13 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8l4 4v3M8 9h4M8 13h2" />
    <circle cx="16" cy="16" r="3" />
    <path d="m18.2 18.2 2.8 2.8" />
  </>,
);
const Atividade = desenhar(<path d="M3 12h4l3-8 4 16 3-8h4" />);

const ICONE_DA_TELA: Record<string, IconeMenu> = {
  dashboard: HomeIcon,
  empresas: Predio,
  filiais: Loja,
  'unidades-administrativas': Organograma,
  departamentos: Pasta,
  locais: Pino,
  bens: Cubo,
  'tipos-bens': Grade,
  'tipos-produtos': Camadas,
  plaquetas: Etiqueta,
  inventarios: Prancheta,
  conciliacoes: CheckCircleIcon,
  divergencias: WarningIcon,
  depreciacoes: Tendencia,
  responsaveis: UserIcon,
  'transferencias-bens': Setas,
  'baixas-bens': Caixa,
  'termos-entrega': Contrato,
  'historico-localizacao-bens': ClockIcon,
  relatorios: ChartBarIcon,
  exportacoes: DownloadIcon,
  usuarios: UsersIcon,
  permissoes: LockIcon,
  auditorias: Lupa,
  'trilha-auditoria': Atividade,
};

const ICONE_DO_GRUPO: Record<string, IconeMenu> = {
  inicio: HomeIcon,
  corporativo: Predio,
  ativos: Cubo,
  inventario: Prancheta,
  depreciacao: Tendencia,
  movimentacoes: Setas,
  relatorios: ChartBarIcon,
  administracao: UsersIcon,
};

export const iconeDaTela = (chave: string): IconeMenu => ICONE_DA_TELA[chave] ?? DocumentIcon;
export const iconeDoGrupo = (chave: string): IconeMenu => ICONE_DO_GRUPO[chave] ?? DocumentIcon;
