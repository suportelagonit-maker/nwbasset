import type { Metadata } from 'next';

import AssinarTermo from '@/components/AssinarTermo';

export const metadata: Metadata = {
  title: 'Assinar termo | NWB Asset',
  robots: { index: false, follow: false },
  // O endereço é secreto: não pode ir junto para outro site.
  referrer: 'no-referrer',
};

export default async function AssinarPage({ params }: { params: Promise<{ codigo: string }> }) {
  return <AssinarTermo codigo={(await params).codigo} />;
}
