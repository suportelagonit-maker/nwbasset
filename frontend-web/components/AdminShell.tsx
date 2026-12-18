import { createHash } from 'node:crypto';

import BarraInferior from '@/components/BarraInferior';
import CascaNwbAsset from '@/components/CascaNwbAsset';
import { PermissoesProvider } from '@/components/Permissoes';
import SeletorEmpresa, { EmpresaAtivaProvider } from '@/components/SeletorEmpresa';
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
  const empresas = acesso?.empresas.length ? acesso.empresas : session.empresas;
  const geral = session.dashboardScope === 'geral';
  // O nome sai da lista do servidor, pelo id: nunca um nome guardado de outra empresa.
  const empresaNome = geral ? 'Painel geral' : (empresas.find((empresa) => empresa.id === session.empresaId)?.nome_fantasia ?? session.empresaNome);
  const podeTrocarEmpresa = !verComo && (session.isSuperAdmin || empresas.length > 1);

  return (
    <PermissoesProvider permissoes={permissoes}>
      <EmpresaAtivaProvider
        empresas={empresas}
        empresaId={geral ? null : session.empresaId}
        nome={empresaNome}
        podeTrocar={empresas.length > 1}
        podeGeral={!verComo && (session.isSuperAdmin || empresas.length > 1)}
        verComo={verComo}
        superAdmin={session.isSuperAdmin}
        usuario={session.userEmail ? createHash('sha256').update(session.userEmail.toLowerCase()).digest('hex').slice(0, 16) : null}
      >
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
        <div className="conteudo-com-barra">
          <SeletorEmpresa className="seletor-empresa--faixa" />
          {children}
        </div>
      </CascaNwbAsset>
      <BarraInferior
        permissoes={permissoes}
        podeVerComo={podeVerComo}
        podeTrocarEmpresa={podeTrocarEmpresa}
        userName={session.userName}
        empresaNome={empresaNome}
      />
      <TabelasNoCelular />
      </EmpresaAtivaProvider>
    </PermissoesProvider>
  );
}
