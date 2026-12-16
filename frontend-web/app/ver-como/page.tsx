import { redirect } from 'next/navigation';

import AdminShell from '@/components/AdminShell';
import VerComo from '@/components/VerComo';
import { getAuthSession } from '@/lib/auth-session';

export default async function VerComoPage() {
  const session = await getAuthSession();

  if (!session.token) {
    redirect('/login');
  }

  return (
    <AdminShell title="Ver como">
      <VerComo empresaNome={session.empresaNome} />
    </AdminShell>
  );
}
