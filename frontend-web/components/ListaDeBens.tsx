'use client';

import { useState, type ReactNode } from 'react';

import { semAcento } from '@/components/JanelaMovimentacao';
import type { BemParaMovimentar } from '@/lib/termos-entrega';

/** Escolha dos bens, com busca. Usada no termo e na transferência. */
export default function ListaDeBens({ bens, marcados, onAlternar, preso, extra, acoes, carregando }: {
  bens: BemParaMovimentar[] | null;
  marcados: Set<string>;
  onAlternar: (bem: BemParaMovimentar) => void;
  /** Por que este bem não pode ser escolhido agora. */
  preso: (bem: BemParaMovimentar) => string | null;
  extra?: (bem: BemParaMovimentar) => ReactNode;
  acoes?: ReactNode;
  carregando: boolean;
}) {
  const [busca, setBusca] = useState('');
  const palavras = semAcento(busca).split(/\s+/).filter(Boolean);
  const visiveis = (bens ?? []).filter((bem) => {
    const texto = semAcento([bem.tombo, bem.nome, bem.detalhe, bem.serie, bem.setor, bem.local, bem.responsavel, bem.termo?.responsavel].filter(Boolean).join(' '));
    return palavras.every((palavra) => texto.includes(palavra));
  });

  return (
    <section aria-label="Bens">
      <div className="flex items-baseline justify-between gap-3">
        <h4 className="text-[15px] font-semibold text-[var(--ink)]">Bens</h4>
        <p className="text-[13px] text-[var(--muted)]">{marcados.size === 1 ? '1 escolhido' : `${marcados.size} escolhidos`}</p>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <input type="search" className="admin-input min-w-[180px] flex-1" placeholder="Buscar por nome, tombo ou sala" aria-label="Buscar bem" value={busca} onChange={(evento) => setBusca(evento.target.value)} />
        {acoes}
      </div>
      <ul className="termo-bens termo-bens--rolar">
        {visiveis.map((bem) => {
          const motivo = preso(bem);
          const marcado = !motivo && marcados.has(String(bem.id));
          return (
            <li key={bem.id} className={motivo ? 'termo-bens__preso' : marcado ? 'termo-bens__marcado' : ''}>
              <label>
                <input type="checkbox" checked={marcado} disabled={Boolean(motivo)} onChange={() => onAlternar(bem)} />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {bem.foto ? <img src={bem.foto} alt="" loading="lazy" /> : <span className="termo-bens__sem-foto" aria-hidden="true" />}
                <span className="min-w-0 flex-1">
                  <b>{bem.nome}</b>
                  <small>{[bem.tombo, bem.detalhe, bem.serie ? `Série ${bem.serie}` : ''].filter(Boolean).join(' · ')}</small>
                  <small>{motivo ?? [bem.setor, bem.local, bem.responsavel ? `com ${bem.responsavel}` : 'sem responsável'].filter(Boolean).join(' · ')}</small>
                </span>
              </label>
              {marcado ? extra?.(bem) : null}
            </li>
          );
        })}
      </ul>
      {carregando ? <p className="mt-3 text-[14px] text-[var(--muted)]">Carregando os bens...</p> : null}
      {bens && visiveis.length === 0 ? <p className="mt-3 text-[14px] text-[var(--muted)]">Nenhum bem encontrado.</p> : null}
    </section>
  );
}
