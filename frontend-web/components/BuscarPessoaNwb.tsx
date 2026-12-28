'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

import { useEscapeToClose } from '@/hooks/use-escape-to-close';
import { handleUnauthorizedClientResponse } from '@/lib/client-auth';

export type ResponsavelEscolhido = Record<string, unknown> & { id: number; nome: string };

type Pessoa = { id: string; nome: string; campus: string | null; vinculos: string[]; telefone_final: string | null; com_cpf: boolean };
type Resultado = { cadastrados: ResponsavelEscolhido[]; pessoas: Pessoa[]; aviso: string | null };

const VINCULOS: Record<string, string> = { colaborador: 'Colaborador', pastor: 'Pastor', voluntario: 'Voluntário' };

async function chamar<T>(caminho: string, corpo: unknown, signal?: AbortSignal): Promise<T | null> {
  let resposta: Response;
  try {
    resposta = await fetch(`/api/admin/responsaveis/nwb-system${caminho}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(corpo),
      signal,
    });
  } catch (falha) {
    if (signal?.aborted) throw falha;
    throw new Error('Sem internet. Tente de novo quando a conexão voltar.');
  }
  const dados = (await resposta.json().catch(() => null)) as (T & { message?: string; errors?: Record<string, string[]> }) | null;
  if (handleUnauthorizedClientResponse(resposta.status, dados?.message)) {
    return null;
  }
  if (!resposta.ok || !dados) {
    throw new Error(Object.values(dados?.errors ?? {}).flat()[0] ?? dados?.message ?? 'Não foi possível concluir. Tente de novo.');
  }
  return dados;
}

type Escolha = {
  filialId: string;
  departamentoId: string;
  onEscolher: (responsavel: ResponsavelEscolhido, novo: boolean) => void;
};

const LINHA = 'flex min-h-14 w-full items-center justify-between gap-3 rounded-[16px] border border-[var(--line)] bg-[var(--nc-card)] px-4 py-2.5 text-left transition hover:border-[var(--accent)] disabled:opacity-60';

/** Pessoas do NWB System conforme se digita; escolher já cadastra como responsável. */
export function PessoasDoNwbSystem({ termo, filialId, departamentoId, onEscolher }: Escolha & { termo: string }) {
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [buscando, setBuscando] = useState(false);
  const [cadastrando, setCadastrando] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const procurado = termo.trim();
  const curto = procurado.length < 3;

  useEffect(() => {
    setErro('');
    setResultado(null);
    setBuscando(!curto);
    if (curto) return;
    const pedido = new AbortController();
    const espera = setTimeout(async () => {
      try {
        const resposta = await chamar<Resultado>('/busca', { termo: procurado }, pedido.signal);
        if (!pedido.signal.aborted) setResultado(resposta);
      } catch (falha) {
        if (!pedido.signal.aborted) setErro((falha as Error).message);
      } finally {
        if (!pedido.signal.aborted) setBuscando(false);
      }
    }, 450);
    return () => {
      clearTimeout(espera);
      pedido.abort();
    };
  }, [procurado, curto]);

  async function escolher(pessoa: Pessoa) {
    setCadastrando(pessoa.id);
    setErro('');
    try {
      const resposta = await chamar<{ data: ResponsavelEscolhido }>('', { cadastro_id: pessoa.id, filial_id: Number(filialId), departamento_id: Number(departamentoId) });
      if (resposta) onEscolher(resposta.data, true);
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setCadastrando(null);
    }
  }

  const nada = resultado && !resultado.aviso && resultado.cadastrados.length === 0 && resultado.pessoas.length === 0;

  return (
    <div className="space-y-3" aria-live="polite">
      {curto ? <p className="text-[12px] leading-5 text-[var(--muted)]">Digite pelo menos 3 letras. Pode ser parte do nome, sobrenome, telefone, e-mail ou CPF.</p> : null}
      {buscando ? <p className="text-sm text-[var(--muted)]">Buscando no NWB System...</p> : null}
      {erro ? <p role="alert" className="text-sm font-medium text-[var(--rose)]">{erro}</p> : null}
      {nada ? <p className="text-sm leading-6 text-[var(--muted)]">Ninguém encontrado. O telefone e o e-mail precisam estar completos.</p> : null}

      {resultado && resultado.cadastrados.length > 0 ? (
        <section className="space-y-2">
          <h4 className="text-[13px] font-semibold text-[var(--ink)]">Já é responsável aqui</h4>
          {resultado.cadastrados.map((item) => (
            <button key={item.id} type="button" className={LINHA} disabled={cadastrando !== null || item.status !== 'ativo'} onClick={() => onEscolher(item, false)}>
              <span className="min-w-0">
                <span className="block font-semibold text-[var(--ink)]">{item.nome}</span>
                <span className="block text-[12px] text-[var(--muted)]">{[item.departamento_nome, item.status === 'ativo' ? null : 'Inativo'].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="shrink-0 text-[13px] font-semibold text-[var(--accent-deep)]">Escolher</span>
            </button>
          ))}
        </section>
      ) : null}

      {resultado && resultado.pessoas.length > 0 ? (
        <section className="space-y-2">
          <h4 className="text-[13px] font-semibold text-[var(--ink)]">No NWB System</h4>
          {resultado.pessoas.map((pessoa) => (
            <button key={pessoa.id} type="button" className={LINHA} disabled={cadastrando !== null} onClick={() => void escolher(pessoa)}>
              <span className="min-w-0">
                <span className="block font-semibold text-[var(--ink)]">{pessoa.nome}</span>
                <span className="block text-[12px] text-[var(--muted)]">
                  {[pessoa.campus, ...pessoa.vinculos.map((v) => VINCULOS[v] ?? v), pessoa.telefone_final ? `Telefone final ${pessoa.telefone_final}` : null].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="shrink-0 text-[13px] font-semibold text-[var(--accent-deep)]">{cadastrando === pessoa.id ? 'Cadastrando...' : 'Escolher'}</span>
            </button>
          ))}
        </section>
      ) : null}
      {resultado?.aviso ? <p className="text-[13px] leading-5 text-[var(--ink)]">{resultado.aviso}</p> : null}
    </div>
  );
}

/** A mesma busca em janela, para usar sem sair do formulário do bem. */
export default function BuscarPessoaNwb({ onFechar, ...escolha }: Escolha & { onFechar: () => void }) {
  const [termo, setTermo] = useState('');

  useEscapeToClose(true, onFechar);

  // Direto no body: abre por cima do formulário que chamou a busca.
  return createPortal(
    <div className="admin-modal-overlay">
      <div role="dialog" aria-modal="true" aria-labelledby="buscar-pessoa-titulo" className="panel-surface admin-modal-shell w-full max-w-xl rounded-[24px] p-4 md:p-5">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div className="min-w-0">
            <h3 id="buscar-pessoa-titulo" className="admin-modal-title">Buscar responsável</h3>
            <p className="admin-modal-copy">Procure no NWB System. Ao escolher, a pessoa já fica cadastrada aqui.</p>
          </div>
          <button type="button" className="admin-btn-secondary shrink-0" onClick={onFechar}>Fechar</button>
        </div>

        <label className="admin-field mt-3">
          Nome, sobrenome, telefone, e-mail ou CPF
          <input autoFocus className="admin-input" value={termo} maxLength={120} autoComplete="off" enterKeyHint="search" onChange={(evento) => setTermo(evento.target.value)} />
        </label>

        <div className="admin-modal-content mt-3 pr-1">
          <PessoasDoNwbSystem termo={termo} {...escolha} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
