/**
 * Inventários que este aparelho abriu, para continuar a contagem sem rede.
 *
 * Guarda só o necessário para escolher onde está contando: nome do inventário
 * e nomes dos locais. Nada de bens, valores ou pessoas. É apagado quando a
 * sessão termina (RegistrarServiceWorker); as leituras não enviadas ficam.
 */
export type InventarioGuardado = {
  id: number;
  nome: string;
  locais: Array<{ id: number; nome: string }>;
};

const CHAVE = 'nwbasset:contagem:offline:v1';
const MAXIMO = 5;

export function inventariosGuardados(): InventarioGuardado[] {
  try {
    const lista = JSON.parse(window.localStorage.getItem(CHAVE) ?? '[]');
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}

export function guardarInventario(inventario: InventarioGuardado) {
  try {
    const outros = inventariosGuardados().filter((item) => item.id !== inventario.id);
    window.localStorage.setItem(CHAVE, JSON.stringify([inventario, ...outros].slice(0, MAXIMO)));
  } catch {
    // Sem armazenamento local a contagem segue, só não reabre sem rede.
  }
}

export function esquecerInventario(id: number) {
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(inventariosGuardados().filter((item) => item.id !== id)));
  } catch {
    // idem
  }
}

export function esquecerInventarios() {
  try {
    window.localStorage.removeItem(CHAVE);
  } catch {
    // idem
  }
}
