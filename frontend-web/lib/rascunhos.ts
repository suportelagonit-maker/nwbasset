/**
 * Rascunhos do que a pessoa está preenchendo, guardados no próprio aparelho.
 *
 * Guardar aqui, e não no servidor, é o que faz funcionar sem internet, com a
 * sessão vencida ou com o aplicativo fechado no meio. A chave leva a pessoa e a
 * empresa: num celular compartilhado, uma não vê o rascunho da outra.
 *
 * Textos ficam no localStorage (gravação imediata, a cada tecla); fotos e
 * documentos, que não cabem lá, no IndexedDB, com a mesma chave.
 */

export type Campos = Record<string, unknown>;

export type Rascunho = {
  versao: 2;
  titulo: string;
  /** Como o formulário estava ao abrir: só o que mudou em relação a ele volta. */
  base: Campos;
  dados: Campos;
  passo: number;
  anexos: number;
  salvoEm: string;
};

export type RascunhoListado = { chave: string; alvo: string; titulo: string; salvoEm: string };

export type ArquivoGuardado = { id: string; file: File; name: string; tipoDocumento?: string };
export type ArquivosGuardados = { imagens: ArquivoGuardado[]; documentos: ArquivoGuardado[] };

const PREFIXO = 'nwbasset:rascunho:v2:';
const VALIDADE_MS = 30 * 24 * 60 * 60 * 1000;
export const EVENTO_RASCUNHOS = 'nwbasset:rascunhos';

export function prefixoDoEscopo(usuario: string | null, empresaId: number | null, escopo: string): string {
  return `${PREFIXO}${usuario ?? 'sem-usuario'}:${empresaId ?? 'geral'}:${escopo}:`;
}

export const iguais = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

function avisar() {
  window.dispatchEvent(new Event(EVENTO_RASCUNHOS));
}

function interpretar(bruto: string | null): Rascunho | null {
  try {
    const lido = JSON.parse(bruto ?? 'null') as Rascunho | null;
    const valido = lido?.versao === 2 && lido.dados && lido.base && Date.now() - Date.parse(lido.salvoEm) < VALIDADE_MS;
    return valido ? lido : null;
  } catch {
    return null;
  }
}

export function lerRascunho(chave: string): Rascunho | null {
  try {
    return interpretar(window.localStorage.getItem(chave));
  } catch {
    return null;
  }
}

/** Devolve false quando o aparelho recusou (sem espaço ou armazenamento bloqueado). */
export function gravarRascunho(chave: string, rascunho: Rascunho): boolean {
  try {
    window.localStorage.setItem(chave, JSON.stringify(rascunho));
    avisar();
    return true;
  } catch {
    return false;
  }
}

export function apagarRascunho(chave: string): void {
  try {
    if (window.localStorage.getItem(chave) !== null) {
      window.localStorage.removeItem(chave);
      avisar();
    }
  } catch {
    // Armazenamento bloqueado: não há rascunho para apagar.
  }
  void guardarArquivos(chave, { imagens: [], documentos: [] });
}

/**
 * Aplica sobre o registro atual só o que a pessoa mudou. Se alguém alterou
 * outro campo enquanto o rascunho estava parado, essa alteração não se perde.
 */
export function mesclar(atual: Campos, rascunho: Rascunho): Campos {
  const resultado = { ...atual };
  for (const [campo, valor] of Object.entries(rascunho.dados)) {
    if (!iguais(valor, rascunho.base[campo])) {
      resultado[campo] = valor;
    }
  }
  return resultado;
}

export function listarRascunhos(prefixo: string): RascunhoListado[] {
  const lista: RascunhoListado[] = [];
  try {
    for (const chave of Object.keys(window.localStorage)) {
      if (!chave.startsWith(PREFIXO)) continue;
      const rascunho = interpretar(window.localStorage.getItem(chave));
      if (!rascunho) {
        // Vencido ou ilegível.
        window.localStorage.removeItem(chave);
        void guardarArquivos(chave, { imagens: [], documentos: [] });
        continue;
      }
      if (chave.startsWith(prefixo)) {
        lista.push({ chave, alvo: chave.slice(prefixo.length), titulo: rascunho.titulo, salvoEm: rascunho.salvoEm });
      }
    }
  } catch {
    return [];
  }
  return lista.sort((a, b) => b.salvoEm.localeCompare(a.salvoEm));
}

/** Rascunho da versão anterior (só cadastro novo): passa para o formato atual. */
export function aproveitarRascunhoAntigo(chaveAntiga: string, chaveNova: string, titulo: string): void {
  try {
    const bruto = window.localStorage.getItem(chaveAntiga);
    if (!bruto) return;
    window.localStorage.removeItem(chaveAntiga);
    const antigo = JSON.parse(bruto) as { form?: Campos; activeStepIndex?: number; savedAt?: string } | null;
    if (!antigo?.form || lerRascunho(chaveNova)) return;
    gravarRascunho(chaveNova, {
      versao: 2,
      titulo,
      base: {},
      dados: antigo.form,
      passo: Number(antigo.activeStepIndex ?? 0),
      anexos: 0,
      salvoEm: antigo.savedAt || new Date().toISOString(),
    });
  } catch {
    // Ilegível: segue sem ele.
  }
}

function comDeposito<T>(modo: IDBTransactionMode, acao: (deposito: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const abertura = indexedDB.open('nwbasset-rascunhos', 1);
    abertura.onupgradeneeded = () => abertura.result.createObjectStore('arquivos');
    abertura.onerror = () => reject(abertura.error);
    abertura.onsuccess = () => {
      const bd = abertura.result;
      const transacao = bd.transaction('arquivos', modo);
      const pedido = acao(transacao.objectStore('arquivos'));
      transacao.oncomplete = () => {
        bd.close();
        resolve(pedido.result);
      };
      transacao.onabort = () => {
        bd.close();
        reject(transacao.error);
      };
    };
  });
}

export async function guardarArquivos(chave: string, arquivos: ArquivosGuardados): Promise<boolean> {
  try {
    const vazio = arquivos.imagens.length + arquivos.documentos.length === 0;
    await comDeposito<unknown>('readwrite', (deposito) => (vazio ? deposito.delete(chave) : deposito.put(arquivos, chave)) as IDBRequest<unknown>);
    return true;
  } catch {
    return false;
  }
}

export async function lerArquivos(chave: string): Promise<ArquivosGuardados | null> {
  try {
    return (await comDeposito<ArquivosGuardados | undefined>('readonly', (deposito) => deposito.get(chave))) ?? null;
  } catch {
    return null;
  }
}
