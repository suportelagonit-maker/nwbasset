import type { NextRequest } from 'next/server';

import { API_BASE_URL } from '@/lib/api-base';
import { cabecalhosDeOrigem } from '@/lib/cabecalhos-origem';

type Contexto = { params: Promise<{ codigo: string; acao?: string[] }> };

/** Assinatura do termo no celular: público, protegido pelo código do link e pelo CPF. */
async function repassar(request: NextRequest, { params }: Contexto) {
  const { codigo, acao = [] } = await params;
  const caminho = acao.join('/');

  if (!/^[A-Za-z0-9]{48}$/.test(codigo) || !['', 'abrir', 'assinar'].includes(caminho)) {
    return Response.json({ message: 'Link inválido.' }, { status: 404 });
  }

  const resposta = await fetch(`${API_BASE_URL}/public/termos/${codigo}${caminho ? `/${caminho}` : ''}`, {
    method: request.method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...cabecalhosDeOrigem(request) },
    body: request.method === 'POST' ? await request.text() : undefined,
    cache: 'no-store',
  });

  return new Response(await resposta.text(), { status: resposta.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

export { repassar as GET, repassar as POST };
