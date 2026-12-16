'use client';

import { useEffect, useState } from 'react';

import InstalarApp from '@/components/InstalarApp';

const CHAVE = 'nwbasset:convite-instalar:dispensado';
const DIAS = 30;

/** Convite no painel, só no celular e só para quem ainda não instalou. */
export default function ConviteInstalar() {
  const [mostrar, setMostrar] = useState(false);

  useEffect(() => {
    const instalado =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    let dispensadoEm = 0;
    try {
      dispensadoEm = Number(window.localStorage.getItem(CHAVE) ?? 0);
    } catch {
      // Sem armazenamento local: mostra de novo na próxima visita.
    }
    setMostrar(
      !instalado &&
        /android|iphone|ipad|ipod/i.test(window.navigator.userAgent) &&
        Date.now() - dispensadoEm > DIAS * 24 * 60 * 60 * 1000,
    );
  }, []);

  if (!mostrar) {
    return null;
  }

  return (
    <section className="panel-surface mb-4 rounded-[22px] md:hidden">
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <p className="text-[14px] leading-5 text-[var(--ink)]">
          <b>Use como aplicativo.</b> Abre em tela cheia, recebe avisos e permite contar sem internet.
        </p>
        <button
          type="button"
          onClick={() => {
            setMostrar(false);
            try {
              window.localStorage.setItem(CHAVE, String(Date.now()));
            } catch {
              // idem
            }
          }}
          className="-mr-2 -mt-2 min-h-[44px] shrink-0 px-2 text-[13px] font-semibold text-[var(--muted)]"
        >
          Agora não
        </button>
      </div>
      <InstalarApp />
    </section>
  );
}
