'use client';

import { useMemo, useState } from 'react';

import { useEscapeToClose } from '@/hooks/use-escape-to-close';

type Plaqueta = { id: number; numero_plaqueta: string };

const numero = (valor: string) => Number(valor.replace(/\D/g, '') || NaN);

/** Imprime uma faixa de etiquetas de uma vez (ex.: da 0001 à 0030). */
export default function ImprimirEtiquetas({ plaquetas }: { plaquetas: Plaqueta[] }) {
  const [aberto, setAberto] = useState(false);
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');

  useEscapeToClose(aberto, () => setAberto(false));

  const ordenadas = useMemo(
    () => [...plaquetas].sort((a, b) => a.numero_plaqueta.localeCompare(b.numero_plaqueta, 'pt-BR', { numeric: true })),
    [plaquetas],
  );
  const inicio = de ? numero(de) : -Infinity;
  const fim = ate ? numero(ate) : Infinity;
  const escolhidas = ordenadas.filter((item) => {
    const valor = numero(item.numero_plaqueta);
    return valor >= inicio && valor <= fim;
  });
  const demais = escolhidas.length > 500;

  if (plaquetas.length === 0) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        className="admin-btn-secondary"
        onClick={() => {
          setDe(ordenadas[0]?.numero_plaqueta ?? '');
          setAte(ordenadas.at(-1)?.numero_plaqueta ?? '');
          setAberto(true);
        }}
      >
        Imprimir várias
      </button>

      {aberto ? (
        <div className="admin-dialog-overlay">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Imprimir etiquetas"
            className="panel-surface admin-dialog-shell rounded-[24px] p-4 shadow-[0_22px_64px_rgba(15,23,42,0.18)]"
          >
            <h3 className="admin-modal-title">Imprimir etiquetas</h3>
            <p className="admin-modal-copy max-w-none">Escolha da primeira à última etiqueta.</p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <label className="admin-field">
                Da etiqueta
                <input inputMode="numeric" className="admin-input" value={de} onChange={(evento) => setDe(evento.target.value)} />
              </label>
              <label className="admin-field">
                Até a etiqueta
                <input inputMode="numeric" className="admin-input" value={ate} onChange={(evento) => setAte(evento.target.value)} />
              </label>
            </div>
            <p role="status" className="mt-3 text-[14px] text-[var(--ink)]">
              {demais ? 'São mais de 500. Imprima em partes.' : `${escolhidas.length} etiqueta(s) nesta faixa.`}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="admin-btn-secondary" onClick={() => setAberto(false)}>
                Cancelar
              </button>
              <button
                type="button"
                className="admin-btn-primary"
                disabled={escolhidas.length === 0 || demais}
                onClick={() => {
                  window.open(`/patrimonio/etiqueta?ids=${escolhidas.map((item) => item.id).join(',')}`, '_blank', 'noopener');
                  setAberto(false);
                }}
              >
                Ver e imprimir
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
