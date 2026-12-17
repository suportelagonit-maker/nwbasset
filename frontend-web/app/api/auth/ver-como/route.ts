import { NextResponse } from 'next/server';

import { API_BASE_URL } from '@/lib/api-base';
import { USER_IS_SUPER_ADMIN_COOKIE, getAuthSession, sessionCookieOptions } from '@/lib/auth-session';
import { cabecalhosDeOrigem } from '@/lib/cabecalhos-origem';

/** "Ver como": quem guarda e aplica o perfil simulado é o backend, na sessão. */
async function encaminhar(request: Request, metodo: 'GET' | 'POST' | 'DELETE') {
  const session = await getAuthSession();

  if (!session.token) {
    return NextResponse.json({ message: 'Sessão expirada.' }, { status: 401 });
  }

  let corpo: string | undefined;

  if (metodo === 'POST') {
    const dados = (await request.json().catch(() => null)) as { perfil?: string; empresa_id?: number } | null;
    const empresaId = Number(dados?.empresa_id) || session.empresaId;
    if (!empresaId) {
      return NextResponse.json({ message: 'Escolha uma empresa antes de usar o "Ver como".' }, { status: 422 });
    }
    corpo = JSON.stringify({ perfil: dados?.perfil, empresa_id: empresaId });
  }

  try {
    const resposta = await fetch(`${API_BASE_URL}/auth/ver-como`, {
      method: metodo,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...cabecalhosDeOrigem(request),
        Authorization: `Bearer ${session.token}`,
      },
      body: corpo,
      cache: 'no-store',
    });
    const retorno = NextResponse.json(await resposta.json().catch(() => null), { status: resposta.status });

    if (resposta.ok && metodo !== 'GET') {
      // Durante a simulação a tela não deve oferecer nada de super admin.
      retorno.cookies.set(USER_IS_SUPER_ADMIN_COOKIE, metodo === 'DELETE' ? '1' : '0', sessionCookieOptions(request));
    }
    return retorno;
  } catch {
    return NextResponse.json({ message: 'Sem conexão com o servidor. Tente de novo.' }, { status: 503 });
  }
}

export const GET = (request: Request) => encaminhar(request, 'GET');
export const POST = (request: Request) => encaminhar(request, 'POST');
export const DELETE = (request: Request) => encaminhar(request, 'DELETE');
