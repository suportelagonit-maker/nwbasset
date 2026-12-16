'use client';

import { useCallback, useEffect, useState } from 'react';

import LeitorCodigo from '@/components/LeitorCodigo';
import { enfileirar, listarPendentes, novoOrigemId } from '@/lib/fila-contagem';
import { inventariosGuardados, type InventarioGuardado } from '@/lib/inventarios-offline';

/**
 * Continuar a contagem com o aplicativo fechado e aberto de novo sem rede.
 *
 * Esta página não fala com o servidor nem mostra dado do patrimônio: só lê
 * etiquetas e põe na mesma fila da tela de contagem, que envia tudo quando a
 * rede volta. Por isso o service worker pode guardá-la no aparelho.
 */
export default function ContagemOffline() {
  const [inventarios, setInventarios] = useState<InventarioGuardado[]>([]);
  const [inventarioId, setInventarioId] = useState<number | null>(null);
  const [localId, setLocalId] = useState('');
  const [codigo, setCodigo] = useState('');
  const [guardadas, setGuardadas] = useState(0);
  const [ultimas, setUltimas] = useState<string[]>([]);
  const [leitorAberto, setLeitorAberto] = useState(false);
  const [online, setOnline] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    const lista = inventariosGuardados();
    const pedido = Number(new URLSearchParams(window.location.search).get('inventario'));
    setInventarios(lista);
    setInventarioId(lista.find((item) => item.id === pedido)?.id ?? lista[0]?.id ?? null);
    setOnline(navigator.onLine);

    const atualizar = () => setOnline(navigator.onLine);
    window.addEventListener('online', atualizar);
    window.addEventListener('offline', atualizar);
    return () => {
      window.removeEventListener('online', atualizar);
      window.removeEventListener('offline', atualizar);
    };
  }, []);

  const contarFila = useCallback(async (id: number) => {
    setGuardadas((await listarPendentes(id).catch(() => [])).length);
  }, []);

  // Local escolhido antes de a rede cair: é o mesmo registro da tela normal.
  useEffect(() => {
    if (!inventarioId) {
      return;
    }
    setUltimas([]);
    void contarFila(inventarioId);
    try {
      const contexto = JSON.parse(window.localStorage.getItem(`nwbasset:contagem:ctx:v1:${inventarioId}`) ?? 'null');
      setLocalId(contexto?.local ? String(contexto.local) : '');
    } catch {
      setLocalId('');
    }
  }, [inventarioId, contarFila]);

  async function registrar(lido: string) {
    const valor = lido.trim().slice(0, 255);
    if (!valor || !inventarioId) {
      return;
    }
    try {
      await enfileirar({
        origem_id: novoOrigemId(),
        inventario_id: inventarioId,
        codigo: valor,
        local_id: localId ? Number(localId) : null,
        responsavel_id: null,
        lido_em: new Date().toISOString(),
      });
      setErro(null);
      setUltimas((atual) => [valor, ...atual].slice(0, 20));
      await contarFila(inventarioId);
    } catch {
      setErro(`A leitura ${valor} não pôde ser guardada neste aparelho. Anote o número.`);
    }
  }

  const inventario = inventarios.find((item) => item.id === inventarioId);

  return (
    <main className="mx-auto grid min-h-[100dvh] w-full max-w-[560px] content-start gap-4 px-4 pb-[calc(24px+env(safe-area-inset-bottom))] pt-[calc(20px+env(safe-area-inset-top))]">
      <LeitorCodigo
        aberto={leitorAberto}
        onFechar={() => setLeitorAberto(false)}
        onLer={(lido) => void registrar(lido)}
        confirmar={false}
        continuo
        retorno={ultimas[0] ? `${ultimas[0]}: guardada neste aparelho` : null}
        titulo="Contagem sem internet"
        descricao="Aponte a câmera para a etiqueta. Pode ler uma atrás da outra."
      />

      <header>
        <h1 className="text-[1.4rem] font-semibold text-[var(--ink)]">Contagem sem internet</h1>
        <p className="mt-1.5 text-[14px] leading-6 text-[var(--muted)]">
          As leituras ficam guardadas neste aparelho e sobem quando você abrir o inventário com internet.
        </p>
      </header>

      {online ? (
        <section className="panel-surface rounded-[22px] p-4">
          <p className="text-[14px] font-semibold text-[var(--ink)]">Este aparelho está com internet.</p>
          <a
            href={inventarioId ? `/dashboard/inventario/${inventarioId}/contagem` : '/dashboard/patrimonio'}
            className="admin-btn-primary mt-3 w-full"
          >
            {inventarioId ? 'Abrir o inventário e enviar' : 'Abrir o sistema'}
          </a>
        </section>
      ) : null}

      {inventarios.length === 0 ? (
        <section className="panel-surface rounded-[22px] p-4 text-[14px] leading-6 text-[var(--ink)]">
          Nenhum inventário foi aberto neste aparelho. Com internet, abra a contagem uma vez: depois disso ela funciona aqui
          mesmo sem rede.
        </section>
      ) : (
        <section className="panel-surface rounded-[22px] p-4">
          <label className="admin-field">
            Inventário
            <select
              value={inventarioId ?? ''}
              onChange={(evento) => setInventarioId(Number(evento.target.value))}
              className="admin-input"
            >
              {inventarios.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nome}
                </option>
              ))}
            </select>
          </label>
          {inventario?.locais.length ? (
            <label className="admin-field mt-3">
              Onde você está contando
              <select value={localId} onChange={(evento) => setLocalId(evento.target.value)} className="admin-input">
                <option value="">Não informar o local</option>
                {inventario.locais.map((local) => (
                  <option key={local.id} value={local.id}>
                    {local.nome}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          <button type="button" onClick={() => setLeitorAberto(true)} className="admin-btn-primary mt-4 w-full !h-[56px] !text-[15px]">
            Ler etiqueta
          </button>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(evento) => {
              evento.preventDefault();
              void registrar(codigo);
              setCodigo('');
            }}
          >
            <input
              value={codigo}
              onChange={(evento) => setCodigo(evento.target.value)}
              placeholder="Ou digite o número"
              aria-label="Número da plaqueta"
              className="admin-input min-w-0 flex-1"
            />
            <button type="submit" className="admin-btn-secondary shrink-0">
              Contar
            </button>
          </form>
          {erro ? (
            <p role="alert" className="mt-3 text-[14px] font-medium text-[var(--rose)]">
              {erro}
            </p>
          ) : null}
          <p role="status" className="mt-4 text-[14px] text-[var(--ink)]">
            <b>{guardadas}</b> {guardadas === 1 ? 'leitura guardada' : 'leituras guardadas'} para enviar
          </p>
          {ultimas.length ? <p className="mt-1 text-[13px] text-[var(--muted)]">Últimas: {ultimas.join(', ')}</p> : null}
        </section>
      )}
    </main>
  );
}
