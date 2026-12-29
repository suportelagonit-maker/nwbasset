'use client';

import type { ReactNode } from 'react';

import { useEscapeToClose } from '@/hooks/use-escape-to-close';
import { handleUnauthorizedClientResponse } from '@/lib/client-auth';
import { enviar } from '@/lib/enviar';

/** Partes comuns de Termos de entrega e Transferências. */
export const semAcento = (texto: string) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export async function chamar<T>(url: string, opcoes?: RequestInit): Promise<T> {
  const resposta = opcoes ? await enviar(url, opcoes) : await fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' });
  const corpo = (await resposta.json().catch(() => null)) as { data?: T; message?: string; errors?: Record<string, string[]> } | null;

  if (handleUnauthorizedClientResponse(resposta.status, corpo?.message)) {
    throw new Error('Sessão expirada.');
  }
  if (!resposta.ok || corpo?.data === undefined) {
    throw new Error(Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.message ?? 'Não foi possível concluir.');
  }
  return corpo.data;
}

export const emJson = (metodo: string, dados: unknown): RequestInit => ({
  method: metodo,
  headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
  body: JSON.stringify(dados),
});

export const mensagem = (falha: unknown) => (falha instanceof Error ? falha.message : 'Não foi possível concluir.');

export function Janela({ titulo, apoio, onFechar, rodape, children, aviso, erro }: {
  titulo: string; apoio?: string; onFechar: () => void; rodape?: ReactNode; children: ReactNode; aviso?: ReactNode; erro?: string;
}) {
  useEscapeToClose(true, onFechar);
  return (
    <div className="admin-modal-overlay">
      <div role="dialog" aria-modal="true" aria-label={titulo} className="panel-surface admin-modal-shell admin-modal-shell--md rounded-[24px] p-4 md:p-5">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div className="min-w-0">
            <h3 className="admin-modal-title">{titulo}</h3>
            {apoio ? <p className="admin-modal-copy">{apoio}</p> : null}
          </div>
          <button type="button" className="admin-btn-secondary shrink-0" onClick={onFechar}>Fechar</button>
        </div>
        {aviso}
        <div className="admin-modal-content mt-3 grid content-start gap-4 pr-1">{children}</div>
        {erro ? <p role="alert" className="mt-3 text-[14px] font-medium text-[var(--rose)]">{erro}</p> : null}
        {rodape ? <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-[var(--line)] pt-3 max-md:[&>*]:flex-1">{rodape}</div> : null}
      </div>
    </div>
  );
}

