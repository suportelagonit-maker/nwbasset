'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useEscapeToClose } from '@/hooks/use-escape-to-close';
import { handleUnauthorizedClientResponse } from '@/lib/client-auth';

export type ResponsavelEscolhido = Record<string, unknown> & { id: number; nome: string };

type Pessoa = { id: string; nome: string; campus: string | null; vinculos: string[]; telefone_final: string | null; telefone: string | null; email: string | null; com_cpf: boolean };
type Resultado = { cadastrados: ResponsavelEscolhido[]; pessoas: Pessoa[]; aviso: string | null };

const VINCULOS: Record<string, string> = { colaborador: 'Colaborador', pastor: 'Pastor', voluntario: 'Voluntário' };

/** `completar`: a pessoa já é responsável aqui; a escolha só preenche o que falta nela. */
export async function completarResponsavel(id: number, cadastroId?: string) {
  return chamar<{ data: ResponsavelEscolhido }>(`/${id}/nwb-system`, cadastroId ? { cadastro_id: cadastroId } : {});
}

async function chamar<T>(caminho: string, corpo: unknown, signal?: AbortSignal): Promise<T | null> {
  let resposta: Response;
  try {
    resposta = await fetch(`/api/admin/responsaveis${caminho}`, {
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
  completar?: number;
  onEscolher: (responsavel: ResponsavelEscolhido, novo: boolean) => void;
};

const LINHA = 'flex min-h-11 w-full items-center justify-between gap-3 rounded-[10px] px-3 py-1.5 text-left transition hover:bg-[var(--nc-surface-elevated)] focus-visible:bg-[var(--nc-surface-elevated)] disabled:opacity-60';
const DETALHE = 'block break-words text-[12px] leading-4 text-[var(--muted)]';
const GRUPO = 'px-3 pb-1 pt-1.5 text-[12px] font-semibold text-[var(--muted)]';

/** Pessoas do NWB System conforme se digita; escolher já cadastra como responsável. */
export function PessoasDoNwbSystem({ termo, filialId, departamentoId, completar, onEscolher }: Escolha & { termo: string }) {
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
        const resposta = await chamar<Resultado>('/nwb-system/busca', { termo: procurado }, pedido.signal);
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
      const resposta = completar
        ? await completarResponsavel(completar, pessoa.id)
        : await chamar<{ data: ResponsavelEscolhido }>('/nwb-system', { cadastro_id: pessoa.id, filial_id: Number(filialId), departamento_id: Number(departamentoId) });
      if (resposta) onEscolher(resposta.data, true);
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setCadastrando(null);
    }
  }

  const nada = resultado && !resultado.aviso && (completar || resultado.cadastrados.length === 0) && resultado.pessoas.length === 0;

  return (
    <div aria-live="polite">
      {curto ? <p className="px-3 py-2 text-[12px] leading-5 text-[var(--muted)]">Digite pelo menos 3 letras. Pode ser parte do nome, sobrenome, telefone, e-mail ou CPF.</p> : null}
      {buscando ? <p className="px-3 py-2 text-[13px] text-[var(--muted)]">Buscando no NWB System...</p> : null}
      {erro ? <p role="alert" className="px-3 py-2 text-[13px] font-medium text-[var(--rose)]">{erro}</p> : null}
      {nada ? <p className="px-3 py-2 text-[13px] leading-5 text-[var(--muted)]">Ninguém encontrado. O telefone e o e-mail precisam estar completos.</p> : null}

      {resultado && !completar && resultado.cadastrados.length > 0 ? (
        <section>
          <h4 className={GRUPO}>Já é responsável aqui</h4>
          {resultado.cadastrados.map((item) => (
            <button key={item.id} type="button" className={LINHA} disabled={cadastrando !== null || item.status !== 'ativo'} onClick={() => onEscolher(item, false)}>
              <span className="min-w-0">
                <span className="block text-[14px] font-medium leading-5 text-[var(--ink)]">{item.nome}</span>
                <span className={DETALHE}>{[item.departamento_nome, item.status === 'ativo' ? null : 'Inativo'].filter(Boolean).join(' · ')}</span>
                {item.telefone ? <span className={DETALHE}>{String(item.telefone)}</span> : null}
                {item.email ? <span className={DETALHE}>{String(item.email)}</span> : null}
              </span>
            </button>
          ))}
        </section>
      ) : null}

      {resultado && resultado.pessoas.length > 0 ? (
        <section>
          <h4 className={GRUPO}>No NWB System</h4>
          {resultado.pessoas.map((pessoa) => (
            <button key={pessoa.id} type="button" className={LINHA} disabled={cadastrando !== null} onClick={() => void escolher(pessoa)}>
              <span className="min-w-0">
                <span className="block text-[14px] font-medium leading-5 text-[var(--ink)]">{pessoa.nome}</span>
                <span className={DETALHE}>{[pessoa.campus, ...pessoa.vinculos.map((v) => VINCULOS[v] ?? v)].filter(Boolean).join(' · ')}</span>
                {pessoa.telefone || pessoa.telefone_final ? <span className={DETALHE}>{pessoa.telefone ?? `Telefone final ${pessoa.telefone_final}`}</span> : null}
                {pessoa.email ? <span className={DETALHE}>{pessoa.email}</span> : null}
              </span>
              {cadastrando === pessoa.id ? <span className="shrink-0 text-[12px] font-semibold text-[var(--accent-deep)]">{completar ? 'Buscando...' : 'Cadastrando...'}</span> : null}
            </button>
          ))}
        </section>
      ) : null}
      {resultado?.aviso ? <p className="px-3 py-2 text-[12px] leading-5 text-[var(--muted)]">{resultado.aviso}</p> : null}
    </div>
  );
}

/** Campo de texto com as pessoas em lista suspensa, por cima dos campos de baixo. */
export function CampoComPessoas({ termo, children, ...escolha }: Escolha & { termo: string; children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  const [lugar, setLugar] = useState<CSSProperties | null>(null);
  const caixa = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLDivElement>(null);
  const dentro = (alvo: Node) => Boolean(caixa.current?.contains(alvo) || lista.current?.contains(alvo));
  const visivel = aberto && escolha.departamentoId !== '' && termo.trim().length >= 3;

  // Fora da janela, para o rodapé dela não cortar a lista; segue o campo ao rolar.
  useLayoutEffect(() => {
    if (!visivel) return;
    const posicionar = () => {
      const campo = caixa.current?.querySelector('input')?.getBoundingClientRect();
      if (!campo) return;
      const altura = window.visualViewport?.height ?? window.innerHeight;
      const abaixo = altura - campo.bottom - 12;
      const acima = campo.top - 12;
      const paraCima = abaixo < 180 && acima > abaixo;
      setLugar({
        left: campo.left,
        width: campo.width,
        maxHeight: Math.min(300, paraCima ? acima : abaixo),
        ...(paraCima ? { bottom: window.innerHeight - campo.top + 4 } : { top: campo.bottom + 4 }),
      });
    };
    posicionar();
    window.addEventListener('scroll', posicionar, true);
    window.addEventListener('resize', posicionar);
    window.visualViewport?.addEventListener('resize', posicionar);
    return () => {
      window.removeEventListener('scroll', posicionar, true);
      window.removeEventListener('resize', posicionar);
      window.visualViewport?.removeEventListener('resize', posicionar);
    };
  }, [visivel]);

  useEffect(() => {
    if (!visivel) return;
    // Toque fora, e não perda de foco: no iPhone o botão tocado não recebe foco.
    const fora = (evento: PointerEvent) => {
      if (!dentro(evento.target as Node)) setAberto(false);
    };
    document.addEventListener('pointerdown', fora);
    return () => document.removeEventListener('pointerdown', fora);
  }, [visivel]);

  function teclas(evento: KeyboardEvent) {
    if (!visivel) return;
    if (evento.key === 'Escape') {
      // Fecha só a lista, não o formulário.
      evento.preventDefault();
      setAberto(false);
    } else if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      const itens = [
        ...(caixa.current?.querySelectorAll<HTMLElement>('input') ?? []),
        ...(lista.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? []),
      ];
      const atual = itens.indexOf(document.activeElement as HTMLElement);
      itens[Math.min(itens.length - 1, Math.max(0, atual + (evento.key === 'ArrowDown' ? 1 : -1)))]?.focus();
    }
  }

  return (
    <div
      ref={caixa}
      className="min-w-0"
      onFocus={(evento) => evento.target instanceof HTMLInputElement && setAberto(true)}
      onInput={() => setAberto(true)}
      onBlur={(evento) => evento.relatedTarget && !dentro(evento.relatedTarget) && setAberto(false)}
      onKeyDown={teclas}
    >
      {children}
      {visivel && lugar ? createPortal(
        <div ref={lista} data-lista style={lugar} className="fixed z-[90] overflow-y-auto overscroll-contain rounded-[14px] border border-[var(--line)] bg-[var(--nc-card)] p-1 shadow-[0_12px_32px_rgba(15,23,42,0.18)]">
          <PessoasDoNwbSystem termo={termo} {...escolha} />
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

/** A mesma busca em janela, para usar sem sair do formulário do bem. */
export default function BuscarPessoaNwb({ onFechar, termoInicial = '', ...escolha }: Escolha & { onFechar: () => void; termoInicial?: string }) {
  const [termo, setTermo] = useState(termoInicial);

  useEscapeToClose(true, onFechar);

  // Direto no body: abre por cima do formulário que chamou a busca.
  return createPortal(
    <div className="admin-modal-overlay">
      <div role="dialog" aria-modal="true" aria-labelledby="buscar-pessoa-titulo" className="panel-surface admin-modal-shell w-full max-w-xl rounded-[24px] p-4 md:p-5">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div className="min-w-0">
            <h3 id="buscar-pessoa-titulo" className="admin-modal-title">{escolha.completar ? 'Buscar CPF no NWB System' : 'Buscar responsável'}</h3>
            <p className="admin-modal-copy">{escolha.completar ? 'Escolha a pessoa certa. O CPF, o telefone e o e-mail que faltam são preenchidos.' : 'Procure no NWB System. Ao escolher, a pessoa já fica cadastrada aqui.'}</p>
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
