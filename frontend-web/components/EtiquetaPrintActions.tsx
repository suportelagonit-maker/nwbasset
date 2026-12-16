'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';

export default function EtiquetaPrintActions({ copias }: { copias: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const parametros = useSearchParams();

  return (
    <div className="mt-4 flex flex-wrap items-end gap-3">
      <button type="button" onClick={() => window.print()} className="admin-btn-primary !h-11 !px-5 !text-[14px]">
        Imprimir
      </button>
      <label className="admin-field !w-auto">
        Cópias de cada uma
        <select
          value={copias}
          onChange={(evento) => {
            const novos = new URLSearchParams(parametros.toString());
            novos.set('copias', evento.target.value);
            router.replace(`${pathname}?${novos.toString()}`);
          }}
          className="admin-input"
        >
          {[1, 2, 3, 4, 6, 12].map((quantidade) => (
            <option key={quantidade} value={quantidade}>
              {quantidade}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
