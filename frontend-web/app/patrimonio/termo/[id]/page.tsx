import { notFound, redirect } from 'next/navigation';

import BotaoImprimir from '@/components/BotaoImprimir';
import FolhaTermo from '@/components/FolhaTermo';
import { API_BASE_URL } from '@/lib/api-base';
import { getAuthSession } from '@/lib/auth-session';
import type { TermoCompleto } from '@/lib/termos-entrega';

/** Impressão do termo: duas vias iguais, uma folha A4 cada. */
export default async function TermoEntregaPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthSession();
  if (!session.token || !session.empresaId) redirect('/login');

  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const resposta = await fetch(`${API_BASE_URL}/termos-entrega/${id}`, {
    cache: 'no-store',
    headers: { Accept: 'application/json', Authorization: `Bearer ${session.token}`, 'X-Empresa-Id': String(session.empresaId) },
  }).catch(() => null);
  if (resposta?.status === 401) redirect('/login');
  if (!resposta?.ok) notFound();
  const { data: termo } = (await resposta.json()) as { data: TermoCompleto };

  return (
    <main className="termo-pagina">
      <div className="termo-barra">
        <div>
          <h1>Termo {termo.numero}</h1>
          <p>{termo.assinatura ? 'Assinado pelo celular.' : `2 vias em papel A4: uma fica com a instituição e a outra com ${termo.pessoa.nome}.`}</p>
        </div>
        <BotaoImprimir />
      </div>
      {['1ª via: instituição', '2ª via: quem recebe'].map((via) => (
        <FolhaTermo key={via} termo={termo} via={via} empresaId={session.empresaId} logoUrl={session.empresaLogoUrl} />
      ))}
    </main>
  );
}
