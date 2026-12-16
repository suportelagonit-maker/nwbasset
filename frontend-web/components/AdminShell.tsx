import BarraInferior from '@/components/BarraInferior';
import CascaNwbAsset from '@/components/CascaNwbAsset';
import { PermissoesProvider } from '@/components/Permissoes';
import TabelasNoCelular from '@/components/TabelasNoCelular';
import { FaixaVerComo } from '@/components/VerComo';
import { getAcesso, getAuthSession } from '@/lib/auth-session';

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
  // Quem diz o que a pessoa pode (e se esta no "Ver como") e o servidor.
  const acesso = await getAcesso();
  const permissoes = acesso?.permissoes ?? null;
  const verComo = acesso?.verComo ?? null;
  const podeVerComo = Boolean(acesso?.podeVerComo) && !verComo;
  const empresaNome = session.dashboardScope === 'geral' ? 'Painel geral' : session.empresaNome;
  const podeTrocarEmpresa = !verComo && (session.isSuperAdmin || (session.empresas?.length ?? 0) > 1);

  return (
    <PermissoesProvider permissoes={permissoes}>
      <CascaNwbAsset
        userName={session.userName}
        userEmail={session.userEmail}
        empresaNome={empresaNome}
        podeTrocarEmpresa={podeTrocarEmpresa}
        podePermissoes={session.isSuperAdmin}
        podeVerComo={podeVerComo}
        permissoes={permissoes}
      >
        {verComo ? <FaixaVerComo perfil={verComo} /> : null}
        <div className="conteudo-com-barra">{children}</div>
      </CascaNwbAsset>
      <BarraInferior
        permissoes={permissoes}
        podeVerComo={podeVerComo}
        podeTrocarEmpresa={podeTrocarEmpresa}
        userName={session.userName}
        empresaNome={empresaNome}
      />
      <TabelasNoCelular />
    </PermissoesProvider>
  );
}
