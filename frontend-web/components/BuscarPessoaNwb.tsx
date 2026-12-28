'use client';

import { useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';

import { useEscapeToClose } from '@/hooks/use-escape-to-close';
import { handleUnauthorizedClientResponse } from '@/lib/client-auth';

export type ResponsavelEscolhido = Record<string, unknown> & { id: number; nome: string };

type Pessoa = { id: string; nome: string; campus: string | null; vinculos: string[]; telefone_final: string | null; com_cpf: boolean };
type Resultado = { cadastrados: ResponsavelEscolhido[]; pessoas: Pessoa[]; aviso: string | null };

const VINCULOS: Record<string, string> = { colaborador: 'Colaborador', pastor: 'Pastor', voluntario: 'Voluntário' };

async function chamar<T>(caminho: string, corpo: unknown): Promise<T | null> {
  let resposta: Response;
  try {
    resposta = await fetch(`/api/admin/responsaveis/nwb-system${caminho}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(corpo),
    });
  } catch {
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

/** Procura a pessoa no NWB System; escolher já a deixa cadastrada como responsável. */
export default function BuscarPessoaNwb({
  filialId,
  departamentoId,
  onFechar,
  onEscolher,
}: {
  filialId: string;
  departamentoId: string;
  onFechar: () => void;
  onEscolher: (responsavel: ResponsavelEscolhido, novo: boolean) => void;
}) {
  const [termo, setTermo] = useState('');
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const campo = useRef<HTMLInputElement>(null);

  useEscapeToClose(ocupado === null, onFechar);

  async function buscar(evento: FormEvent) {
    evento.preventDefault();
    if (termo.trim().length < 3) {
      setErro('Digite pelo menos 3 letras do nome, ou o CPF.');
      campo.current?.focus();
      return;
    }
    setOcupado('busca');
    setErro('');
    setResultado(null);
    try {
      setResultado(await chamar<Resultado>('/busca', { termo: termo.trim() }));
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  async function escolher(pessoa: Pessoa) {
    setOcupado(pessoa.id);
    setErro('');
    try {
      const resposta = await chamar<{ data: ResponsavelEscolhido }>('', { cadastro_id: pessoa.id, filial_id: Number(filialId), departamento_id: Number(departamentoId) });
      if (resposta) {
        onEscolher(resposta.data, true);
      }
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setOcupado(null);
    }
  }

  const linha = 'flex min-h-14 w-full items-center justify-between gap-3 rounded-[16px] border border-[var(--line)] bg-[var(--nc-card)] px-4 py-2.5 text-left transition hover:border-[var(--accent)] disabled:opacity-60';
  const nada = resultado && !resultado.aviso && resultado.cadastrados.length === 0 && resultado.pessoas.length === 0;

  // Direto no body: abre por cima do formulário que chamou a busca.
  return createPortal(
    <div className="admin-modal-overlay">
      <div role="dialog" aria-modal="true" aria-labelledby="buscar-pessoa-titulo" className="panel-surface admin-modal-shell w-full max-w-xl rounded-[24px] p-4 md:p-5">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div className="min-w-0">
            <h3 id="buscar-pessoa-titulo" className="admin-modal-title">Buscar responsável</h3>
            <p className="admin-modal-copy">Procure no NWB System. Ao escolher, a pessoa já fica cadastrada aqui.</p>
          </div>
          <button type="button" className="admin-btn-secondary shrink-0" onClick={onFechar} disabled={ocupado !== null}>Fechar</button>
        </div>

        <form onSubmit={(evento) => void buscar(evento)} className="mt-3 flex items-end gap-2">
          <label className="admin-field min-w-0 flex-1">
            Nome, CPF ou e-mail
            <input ref={campo} autoFocus className="admin-input" value={termo} maxLength={120} autoComplete="off" enterKeyHint="search" onChange={(evento) => setTermo(evento.target.value)} />
          </label>
          <button type="submit" className="admin-btn-primary shrink-0" disabled={ocupado !== null}>{ocupado === 'busca' ? 'Buscando...' : 'Buscar'}</button>
        </form>
        <p className="mt-1.5 text-[12px] leading-5 text-[var(--muted)]">Buscando pelo CPF, ele já fica no cadastro e sai no termo de entrega.</p>

        <div className="admin-modal-content mt-3 space-y-3 pr-1" aria-live="polite">
          {erro ? <p role="alert" className="text-sm font-medium text-[var(--rose)]">{erro}</p> : null}
          {resultado?.aviso ? <p className="rounded-[14px] border border-[var(--line)] px-4 py-3 text-sm leading-6 text-[var(--ink)]">{resultado.aviso}</p> : null}
          {nada ? <p className="text-sm leading-6 text-[var(--muted)]">Ninguém encontrado. Confira o nome ou tente pelo CPF.</p> : null}

          {resultado && resultado.cadastrados.length > 0 ? (
            <section className="space-y-2">
              <h4 className="text-[13px] font-semibold text-[var(--ink)]">Já é responsável aqui</h4>
              {resultado.cadastrados.map((item) => (
                <button key={item.id} type="button" className={linha} disabled={ocupado !== null || item.status !== 'ativo'} onClick={() => onEscolher(item, false)}>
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
                <button key={pessoa.id} type="button" className={linha} disabled={ocupado !== null} onClick={() => void escolher(pessoa)}>
                  <span className="min-w-0">
                    <span className="block font-semibold text-[var(--ink)]">{pessoa.nome}</span>
                    <span className="block text-[12px] text-[var(--muted)]">
                      {[pessoa.campus, ...pessoa.vinculos.map((v) => VINCULOS[v] ?? v), pessoa.telefone_final ? `Telefone final ${pessoa.telefone_final}` : null].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="shrink-0 text-[13px] font-semibold text-[var(--accent-deep)]">{ocupado === pessoa.id ? 'Cadastrando...' : 'Escolher'}</span>
                </button>
              ))}
            </section>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
