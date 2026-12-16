import ContagemOffline from '@/components/ContagemOffline';

/** Estática e sem dados: é a única página do sistema guardada no aparelho. */
export const dynamic = 'force-static';

export default function ContagemOfflinePage() {
  return <ContagemOffline />;
}
