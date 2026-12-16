import { redirect } from 'next/navigation';

import EtiquetaPrintActions from '@/components/EtiquetaPrintActions';
import PatrimonioEtiquetaCard from '@/components/PatrimonioEtiquetaCard';
import { API_BASE_URL } from '@/lib/api-base';
import { getAuthSession, type AuthSession } from '@/lib/auth-session';

type Plaqueta = {
  id: number;
  numero_plaqueta: string;
  codigo_plaqueta: string;
  codigo_barras_conteudo: string | null;
  bem_patrimonial_descricao: string | null;
};

/**
 * Impressão de etiquetas: uma (`?ids=12`) ou várias (`?ids=12,13,14`).
 *
 * Busca pela área autenticada e dentro da empresa ativa. Antes a página usava
 * a consulta pública só pelo código: duas empresas com a plaqueta 0003 faziam
 * sair a etiqueta da outra. `?codigo=` continua aceito, para links antigos.
 */
async function buscar(session: AuthSession, filtro: string): Promise<Plaqueta[]> {
  const response = await fetch(`${API_BASE_URL}/plaquetas?per_page=500&${filtro}`, {
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${session.token}`,
      'X-Empresa-Id': String(session.empresaId),
    },
  }).catch(() => null);

  if (response?.status === 401) {
    redirect('/login');
  }
  if (!response?.ok) {
    return [];
  }

  const corpo = (await response.json()) as { data?: Plaqueta[] };
  return corpo.data ?? [];
}

export default async function PatrimonioEtiquetaPage({
  searchParams,
}: {
  searchParams: Promise<{ ids?: string; codigo?: string; copias?: string }>;
}) {
  const session = await getAuthSession();

  if (!session.token || !session.empresaId) {
    redirect('/login');
  }

  const params = await searchParams;
  const ids = (params.ids ?? '')
    .split(',')
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, 500);
  const filtro = ids.length ? `ids=${ids.join(',')}` : params.codigo ? `codigo=${encodeURIComponent(params.codigo)}` : '';
  const plaquetas = filtro ? await buscar(session, filtro) : [];
  plaquetas.sort((a, b) => a.numero_plaqueta.localeCompare(b.numero_plaqueta, 'pt-BR', { numeric: true }));
  const copias = Math.min(12, Math.max(1, Number(params.copias ?? '1') || 1));

  return (
    <main className="min-h-screen bg-[var(--nc-surface-elevated)] px-3 py-4 sm:px-4 sm:py-8 print:bg-white print:p-0">
      <div className="mx-auto max-w-5xl rounded-[24px] border border-[var(--line)] bg-[var(--nc-card)] p-4 sm:p-6 print:rounded-none print:border-0 print:bg-white print:p-0">
        <header className="mb-6 print:hidden">
          <h1 className="text-[1.4rem] font-semibold text-[var(--ink)]">
            {plaquetas.length === 1 ? `Etiqueta ${plaquetas[0].numero_plaqueta}` : `${plaquetas.length} etiquetas para imprimir`}
          </h1>
          <p className="mt-1.5 text-[14px] leading-6 text-[var(--muted)]">
            {session.empresaNome}
            {plaquetas.length === 1 && plaquetas[0].bem_patrimonial_descricao ? ` · ${plaquetas[0].bem_patrimonial_descricao}` : ''}
          </p>
          {plaquetas.length ? (
            <EtiquetaPrintActions copias={copias} />
          ) : (
            <p className="mt-4 text-[14px] text-[var(--ink)]">Nenhuma etiqueta desta empresa foi encontrada para imprimir.</p>
          )}
        </header>

        <section className="flex flex-wrap justify-center gap-4 sm:justify-start print:gap-[4mm]">
          {plaquetas.flatMap((plaqueta) =>
            Array.from({ length: copias }, (_, copia) => (
              <PatrimonioEtiquetaCard
                key={`${plaqueta.id}-${copia}`}
                numeroPlaqueta={plaqueta.numero_plaqueta}
                // Só o código curto: o link inteiro virava ~1.000 barras num
                // espaço de 2,5 cm e nenhum leitor conseguia ler.
                barcodeValue={plaqueta.codigo_barras_conteudo || plaqueta.codigo_plaqueta}
                empresaId={session.empresaId}
                empresaNome={session.empresaNome}
                logoSrc={session.empresaLogoUrl}
                className="break-inside-avoid print:shadow-none"
              />
            )),
          )}
        </section>
      </div>
    </main>
  );
}
