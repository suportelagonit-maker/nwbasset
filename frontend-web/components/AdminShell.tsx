import CascaNwbAsset from '@/components/CascaNwbAsset';
import { getAuthMeData, getAuthSession } from '@/lib/auth-session';

type AdminShellProps = {
  // title/subtitle/minimalTopbar seguem na assinatura por compatibilidade com as
  // paginas que ainda os passam; a casca do DS tem o proprio cabecalho.
  title?: string;
  subtitle?: string;
  minimalTopbar?: boolean;
  children: React.ReactNode;
};

export default async function AdminShell({ children }: AdminShellProps) {
  const session = await getAuthSession();
  // Super admin vê tudo; para os demais o menu segue as permissões da empresa.
  const permissoes = session.isSuperAdmin ? null : ((await getAuthMeData())?.permissoes ?? null);
  const empresaNome = session.dashboardScope === 'geral' ? 'Painel geral' : session.empresaNome;
  const podeTrocarEmpresa = session.isSuperAdmin || (session.empresas?.length ?? 0) > 1;

  return (
    <CascaNwbAsset
      userName={session.userName}
      userEmail={session.userEmail}
      empresaNome={empresaNome}
      podeTrocarEmpresa={podeTrocarEmpresa}
      podePermissoes={session.isSuperAdmin}
      permissoes={permissoes}
    >
      {children}
    </CascaNwbAsset>
  );
}
