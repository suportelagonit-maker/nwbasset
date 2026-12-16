'use client';

import { createContext, useContext, type ButtonHTMLAttributes, type ReactNode } from 'react';

/**
 * Permissões em vigor, vindas do servidor (AdminShell). Servem para não
 * oferecer na tela o que seria recusado; quem decide continua sendo a API.
 *
 * `null` = não deu para saber: nesse caso mostra tudo.
 */
const Contexto = createContext<string[] | null>(null);

export function PermissoesProvider({ permissoes, children }: { permissoes: string[] | null; children: ReactNode }) {
  return <Contexto.Provider value={permissoes}>{children}</Contexto.Provider>;
}

export function usePode() {
  const permissoes = useContext(Contexto);
  return (permissao: string) => permissoes === null || permissoes.includes('*') || permissoes.includes(permissao);
}

/** Botão que só existe para quem tem a permissão. */
export function BotaoPermitido({ exige, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { exige: string }) {
  return usePode()(exige) ? <button {...props} /> : null;
}
