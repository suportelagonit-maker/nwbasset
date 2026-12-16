import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { AUTH_TOKEN_COOKIE, DASHBOARD_SCOPE_COOKIE, EMPRESA_ID_COOKIE, TERMO_PENDENTE_COOKIE } from './lib/auth-session';

/** Pessoa que o portal NWB System pediu para abrir. Sobrevive ao login e à escolha da empresa. */
const PESSOA_DO_PORTAL_COOKIE = 'nwbasset_pessoa_portal';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const protectedPrefixes = ['/dashboard', '/users', '/permissoes', '/perfil', '/selecionar-empresa', '/ajuda', '/termo', '/ver-como'];

export function proxy(request: NextRequest) {
  const token = request.cookies.get(AUTH_TOKEN_COOKIE)?.value;
  const empresaId = request.cookies.get(EMPRESA_ID_COOKIE)?.value;
  const dashboardScope = request.cookies.get(DASHBOARD_SCOPE_COOKIE)?.value;
  const pathname = request.nextUrl.pathname;

  // Cartão do portal: entra direto, sem parar no botão "Entrar com NWB ID".
  if (pathname === '/entrar') {
    return NextResponse.redirect(new URL(token ? '/dashboard/patrimonio' : '/login?entrar=1', request.url));
  }

  // "Definir função no NWB Asset", no portal: abre a pessoa na tela de usuários.
  if (pathname === '/acessos') {
    const pessoa = request.nextUrl.searchParams.get('pessoa') ?? '';

    if (!UUID.test(pessoa)) {
      return NextResponse.redirect(new URL(token ? '/users' : '/login?entrar=1', request.url));
    }

    const destino = token ? (empresaId ? `/users?pessoa=${pessoa}` : '/selecionar-empresa') : '/login?entrar=1';
    const resposta = NextResponse.redirect(new URL(destino, request.url));
    resposta.cookies.set(PESSOA_DO_PORTAL_COOKIE, pessoa, { path: '/', maxAge: 600, sameSite: 'lax' });
    return resposta;
  }

  const isProtected = protectedPrefixes.some((prefix) => pathname.startsWith(prefix));

  if (!token && isProtected) {
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Termo de Responsabilidade de Uso e LGPD pendente: só a página do termo é
  // acessível (o backend também recusa a API com 428 até o aceite).
  const termoPendente = request.cookies.get(TERMO_PENDENTE_COOKIE)?.value === '1';
  if (token && termoPendente && pathname !== '/termo' && (isProtected || pathname === '/login')) {
    return NextResponse.redirect(new URL('/termo', request.url));
  }

  if (token && pathname === '/login') {
    if (empresaId || dashboardScope === 'geral') {
      return NextResponse.redirect(new URL('/dashboard/patrimonio', request.url));
    }

    return NextResponse.redirect(new URL('/selecionar-empresa', request.url));
  }

  const pessoaDoPortal = request.cookies.get(PESSOA_DO_PORTAL_COOKIE)?.value ?? '';
  if (token && empresaId && pathname === '/dashboard/patrimonio' && UUID.test(pessoaDoPortal)) {
    const resposta = NextResponse.redirect(new URL(`/users?pessoa=${pessoaDoPortal}`, request.url));
    resposta.cookies.delete(PESSOA_DO_PORTAL_COOKIE);
    return resposta;
  }

  if (token && !empresaId && dashboardScope === 'geral' && pathname === '/dashboard/patrimonio') {
    return NextResponse.next();
  }

  if (token && !empresaId && pathname !== '/selecionar-empresa' && isProtected) {
    return NextResponse.redirect(new URL('/selecionar-empresa', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*', '/users/:path*', '/permissoes/:path*', '/perfil/:path*', '/selecionar-empresa', '/ajuda', '/termo', '/ver-como', '/login', '/entrar', '/acessos'],
};
