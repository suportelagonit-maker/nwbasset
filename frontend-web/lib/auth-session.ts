import { cookies } from 'next/headers';

import { API_BASE_URL } from './api-base';
export const AUTH_TOKEN_COOKIE = 'nwbasset_token';
export const EMPRESA_ID_COOKIE = 'nwbasset_empresa_id';
export const DASHBOARD_SCOPE_COOKIE = 'nwbasset_dashboard_scope';
export const USER_NAME_COOKIE = 'nwbasset_user_name';
export const USER_EMAIL_COOKIE = 'nwbasset_user_email';
export const ACTIVE_EMPRESA_NAME_COOKIE = 'nwbasset_empresa_nome';
export const ACTIVE_EMPRESA_CNPJ_COOKIE = 'nwbasset_empresa_cnpj';
export const ACTIVE_EMPRESA_LOGO_COOKIE = 'nwbasset_empresa_logo';
export const EMPRESAS_OPTIONS_COOKIE = 'nwbasset_empresas_options';
export const USER_IS_SUPER_ADMIN_COOKIE = 'nwbasset_is_super_admin';
/** '1' enquanto o usuário não aceitou a versão vigente do Termo de Uso e LGPD. */
export const TERMO_PENDENTE_COOKIE = 'nwbasset_termo_pendente';

/**
 * Opções comuns dos cookies de sessão. `secure` é ligado quando a requisição
 * chegou por HTTPS — direto ou pelo proxy reverso (cabeçalho X-Forwarded-Proto),
 * que é o caso da VPS, onde o Apache termina o TLS e fala HTTP com o container.
 */
export function sessionCookieOptions(request: Request) {
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const secure = forwardedProto === 'https' || request.url.startsWith('https://');

  return { httpOnly: true, sameSite: 'lax' as const, path: '/', secure };
}

export type EmpresaSessionOption = {
  id: number;
  nome_fantasia: string;
  cnpj?: string | null;
  logo_url?: string | null;
  perfil?: string | null;
};

export type AuthSession = {
  token: string | null;
  empresaId: number | null;
  dashboardScope: 'empresa' | 'geral';
  userName: string | null;
  userEmail: string | null;
  empresaNome: string | null;
  empresaCnpj: string | null;
  empresaLogoUrl: string | null;
  isSuperAdmin: boolean;
  termoPendente: boolean;
  empresas: EmpresaSessionOption[];
};

export type AuthMeData = {
  permissoes?: string[];
  is_super_admin?: boolean;
  empresa_atual?: {
    id?: number;
    nome_fantasia?: string | null;
    cnpj?: string | null;
    logo_url?: string | null;
  };
  empresas?: Array<{
    id: number;
    nome_fantasia?: string | null;
    cnpj?: string | null;
    logo_url?: string | null;
    perfil?: string | null;
  }>;
};

function parseEmpresasCookie(rawValue: string | undefined): EmpresaSessionOption[] {
  if (!rawValue) {
    return [];
  }

  try {
    const parsed = JSON.parse(rawValue) as unknown;

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter(
        (empresa): empresa is EmpresaSessionOption =>
          typeof empresa === 'object' &&
          empresa !== null &&
          typeof (empresa as { id?: unknown }).id === 'number' &&
          typeof (empresa as { nome_fantasia?: unknown }).nome_fantasia === 'string',
      )
      .map((empresa) => ({
        id: empresa.id,
        nome_fantasia: empresa.nome_fantasia,
        cnpj: empresa.cnpj ?? null,
        logo_url: empresa.logo_url ?? null,
        perfil: empresa.perfil ?? null,
      }));
  } catch {
    return [];
  }
}

export async function getAuthSession(): Promise<AuthSession> {
  const cookieStore = await cookies();
  const empresaId = Number(cookieStore.get(EMPRESA_ID_COOKIE)?.value ?? '');
  const dashboardScope = cookieStore.get(DASHBOARD_SCOPE_COOKIE)?.value === 'geral' ? 'geral' : 'empresa';

  return {
    token: cookieStore.get(AUTH_TOKEN_COOKIE)?.value ?? null,
    empresaId: Number.isInteger(empresaId) && empresaId > 0 ? empresaId : null,
    dashboardScope,
    userName: cookieStore.get(USER_NAME_COOKIE)?.value ?? null,
    userEmail: cookieStore.get(USER_EMAIL_COOKIE)?.value ?? null,
    empresaNome: cookieStore.get(ACTIVE_EMPRESA_NAME_COOKIE)?.value ?? null,
    empresaCnpj: cookieStore.get(ACTIVE_EMPRESA_CNPJ_COOKIE)?.value ?? null,
    empresaLogoUrl: cookieStore.get(ACTIVE_EMPRESA_LOGO_COOKIE)?.value ?? null,
    isSuperAdmin: cookieStore.get(USER_IS_SUPER_ADMIN_COOKIE)?.value === '1',
    termoPendente: cookieStore.get(TERMO_PENDENTE_COOKIE)?.value === '1',
    empresas: parseEmpresasCookie(cookieStore.get(EMPRESAS_OPTIONS_COOKIE)?.value),
  };
}

export type Acesso = {
  permissoes: string[] | null;
  verComo: string | null;
  podeVerComo: boolean;
  /** Empresas da pessoa agora, direto do servidor: o cookie é do momento da entrada. */
  empresas: EmpresaSessionOption[];
};

/** Permissões em vigor na empresa ativa e o estado do "Ver como". */
export async function getAcesso(): Promise<Acesso | null> {
  const session = await getAuthSession();

  if (!session.token) {
    return null;
  }

  try {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${session.token}`,
        ...(session.empresaId ? { 'X-Empresa-Id': String(session.empresaId) } : {}),
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      return null;
    }

    const body = (await response.json()) as {
      data?: { empresas?: EmpresaSessionOption[] };
      permissoes?: string[];
      ver_como?: string | null;
      pode_ver_como?: boolean;
      empresas_ver_como?: EmpresaSessionOption[] | null;
    };

    return {
      permissoes: body.permissoes ?? null,
      verComo: body.ver_como ?? null,
      podeVerComo: body.pode_ver_como === true,
      empresas: (body.empresas_ver_como ?? body.data?.empresas ?? []).map(({ id, nome_fantasia, cnpj, logo_url }) => ({ id, nome_fantasia, cnpj, logo_url })),
    };
  } catch {
    return null;
  }
}

export async function getAuthMeData(empresaIdOverride?: number | null): Promise<AuthMeData | null> {
  const session = await getAuthSession();

  if (!session.token) {
    return null;
  }

  const empresaId =
    typeof empresaIdOverride === 'number' && Number.isInteger(empresaIdOverride) && empresaIdOverride > 0
      ? empresaIdOverride
      : session.empresaId;

  try {
    const response = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${session.token}`,
        ...(empresaId ? { 'X-Empresa-Id': String(empresaId) } : {}),
      },
      cache: 'no-store',
    });

    if (!response.ok) {
      return null;
    }

    const body = (await response.json().catch(() => null)) as { data?: AuthMeData } | null;

    return body?.data ?? null;
  } catch {
    return null;
  }
}

