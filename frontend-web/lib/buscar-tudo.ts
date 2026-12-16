/**
 * Consulta de lista que traz TODAS as páginas.
 *
 * A API devolve 15 registros por página quando ninguém pede outra coisa. As
 * telas usavam só a primeira página: do 16º bem em diante o registro existia,
 * mas não aparecia na lista nem nos campos de seleção.
 *
 * Devolve um objeto com a mesma cara de uma Response (`ok`, `status`, `json`,
 * `text`) para substituir o fetch sem mexer no tratamento de erro da tela.
 */

type Corpo = { data?: unknown; meta?: { last_page?: number }; message?: string } | null;

export type RespostaLista = {
  ok: boolean;
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  json: () => Promise<any>;
  text: () => Promise<string>;
};

const POR_PAGINA = 200;
const SIMULTANEAS = 4;

async function buscarPagina(caminho: string, pagina: number) {
  const [base, consulta = ''] = caminho.split('?');
  const parametros = new URLSearchParams(consulta);

  if (!parametros.has('per_page')) {
    parametros.set('per_page', String(POR_PAGINA));
  }
  if (pagina > 1) {
    parametros.set('page', String(pagina));
  }

  const resposta = await fetch(`${base}?${parametros.toString()}`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });

  return { resposta, corpo: (await resposta.json().catch(() => null)) as Corpo };
}

function comoResposta(ok: boolean, status: number, corpo: Corpo): RespostaLista {
  return {
    ok,
    status,
    json: async () => corpo,
    text: async () => corpo?.message ?? '',
  };
}

export async function buscarTudo(caminho: string): Promise<RespostaLista> {
  const primeira = await buscarPagina(caminho, 1);
  const ultima = Number(primeira.corpo?.meta?.last_page ?? 1);

  if (!primeira.resposta.ok || ultima <= 1 || !Array.isArray(primeira.corpo?.data)) {
    return comoResposta(primeira.resposta.ok, primeira.resposta.status, primeira.corpo);
  }

  const paginas: unknown[][] = [primeira.corpo.data];

  for (let inicio = 2; inicio <= ultima; inicio += SIMULTANEAS) {
    const lote = Array.from({ length: Math.min(SIMULTANEAS, ultima - inicio + 1) }, (_, i) => inicio + i);
    const respostas = await Promise.all(lote.map((pagina) => buscarPagina(caminho, pagina)));

    for (const { resposta, corpo } of respostas) {
      // Lista pela metade engana mais do que um erro: falhou uma, falha tudo.
      if (!resposta.ok || !Array.isArray(corpo?.data)) {
        return comoResposta(false, resposta.ok ? 500 : resposta.status, corpo);
      }
      paginas.push(corpo.data);
    }
  }

  return comoResposta(true, 200, { ...primeira.corpo, data: paginas.flat() });
}
