'use client';

import { createContext, useContext, useId, useState, type ReactNode } from 'react';

import type { EmpresaSessionOption } from '@/lib/auth-session';

type EmpresaAtiva = {
  empresas: EmpresaSessionOption[];
  empresaId: number | null;
  nome: string | null;
  podeTrocar: boolean;
  /** Perfil do "Ver como": ao trocar de empresa, a simulação vai junto. */
  verComo: string | null;
  /** Painel geral: indicadores somados de todas as empresas da pessoa. */
  podeGeral: boolean;
  superAdmin: boolean;
  /** Identificador da pessoa (sem dado pessoal), para separar os rascunhos no aparelho. */
  usuario: string | null;
};

const GERAL = 'geral';
const Contexto = createContext<EmpresaAtiva>({
  empresas: [],
  empresaId: null,
  nome: null,
  podeTrocar: false,
  verComo: null,
  podeGeral: false,
  superAdmin: false,
  usuario: null,
});

export function EmpresaAtivaProvider({ children, ...valor }: EmpresaAtiva & { children: ReactNode }) {
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const useEmpresaAtiva = () => useContext(Contexto);

/** Muda a empresa da sessão e abre o caminho pedido, já com os dados dela. */
export function useTrocarEmpresa() {
  const { empresas, superAdmin, verComo } = useEmpresaAtiva();

  return async (valor: string, destino?: string) => {
    const escolhida = empresas.find((empresa) => String(empresa.id) === valor);
    // O cookie tem limite de 4 KB: vai só o necessário de cada empresa.
    const lista = empresas.map(({ id: chave, nome_fantasia }) => ({ id: chave, nome_fantasia }));

    if (verComo && escolhida) {
      const simulacao = await fetch('/api/auth/ver-como', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ perfil: verComo, empresa_id: escolhida.id }),
      });
      if (!simulacao.ok) {
        throw new Error();
      }
    }

    const resposta = await fetch('/api/auth/empresa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        escopo: escolhida ? 'empresa' : 'geral',
        empresa_id: escolhida?.id,
        empresa_nome_fantasia: escolhida?.nome_fantasia,
        empresa_cnpj: escolhida?.cnpj,
        empresa_logo_url: escolhida?.logo_url,
        empresas: lista,
        is_super_admin: superAdmin,
      }),
    });

    if (resposta.status === 401) {
      window.location.assign('/api/auth/logout');
      return;
    }
    if (!resposta.ok) {
      throw new Error();
    }

    // A mesma tela, agora com os dados da nova empresa. Ficha de um bem ou
    // contagem são da empresa anterior: dessas, volta para o painel.
    const caminho = window.location.pathname;
    const serve = escolhida && !/\/\d+(\/|$)/.test(caminho);
    window.location.assign(destino ?? (serve ? caminho : '/dashboard/patrimonio'));
  };
}

/**
 * Empresa em que a pessoa está, sempre à vista: tudo o que se vê e cadastra é
 * dela. Trocar recarrega a página inteira, para nenhum dado da anterior ficar
 * na tela.
 */
export default function SeletorEmpresa({ className = '' }: { className?: string }) {
  const { empresas, empresaId, nome, podeTrocar, podeGeral } = useEmpresaAtiva();
  const trocarEmpresa = useTrocarEmpresa();
  const [trocando, setTrocando] = useState(false);
  const [erro, setErro] = useState('');
  const id = useId();
  const atual = empresaId ? String(empresaId) : GERAL;
  const temEscolha = podeTrocar && empresas.length > 1;

  async function trocar(valor: string) {
    if (valor === atual) {
      return;
    }

    setTrocando(true);
    setErro('');

    try {
      await trocarEmpresa(valor);
    } catch {
      setErro('Não foi possível trocar. Confira a internet e tente de novo.');
      setTrocando(false);
    }
  }

  return (
    <div className={`seletor-empresa ${className}`}>
      <label htmlFor={temEscolha ? id : undefined}>Empresa</label>
      {temEscolha ? (
        <select id={id} value={atual} disabled={trocando} onChange={(evento) => void trocar(evento.target.value)}>
          {podeGeral || !empresaId ? <option value={GERAL}>Todas (painel geral)</option> : null}
          {empresas.map((empresa) => (
            <option key={empresa.id} value={empresa.id}>
              {empresa.nome_fantasia}
            </option>
          ))}
        </select>
      ) : (
        <b>{nome ?? 'Painel geral'}</b>
      )}
      {trocando ? <span role="status">Trocando…</span> : null}
      {erro ? <span role="alert" className="text-[var(--rose)]">{erro}</span> : null}
    </div>
  );
}
