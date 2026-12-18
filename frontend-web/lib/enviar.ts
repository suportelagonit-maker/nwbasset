export const SEM_INTERNET = 'Sem internet. O que você digitou está guardado neste aparelho. Toque em salvar de novo quando a conexão voltar.';

/** fetch para salvar formulário: sem rede, devolve uma resposta com aviso claro em vez de estourar. */
export async function enviar(url: string, opcoes: RequestInit): Promise<Response> {
  try {
    return await fetch(url, opcoes);
  } catch {
    return new Response(JSON.stringify({ message: SEM_INTERNET }), { status: 503, headers: { 'Content-Type': 'application/json' } });
  }
}
