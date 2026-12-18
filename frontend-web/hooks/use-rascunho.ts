'use client';

import { useEffect, useRef, useState } from 'react';

import { useEmpresaAtiva } from '@/components/SeletorEmpresa';
import { apagarRascunho, gravarRascunho, iguais, lerRascunho, mesclar, prefixoDoEscopo, type Campos } from '@/lib/rascunhos';

type Opcoes<T> = {
  /** Que formulário é este. */
  escopo: string;
  /** Registro em edição, ou "novo". */
  alvo: string | number | null | undefined;
  titulo: string;
  /** Formulário aberto para preencher (não vale para consulta). */
  ativo: boolean;
  dados: T;
  aplicar: (dados: T) => void;
  passo?: number;
  aplicarPasso?: (passo: number) => void;
  /** Campos que nunca vão para o aparelho, como senha. */
  semGuardar?: string[];
  /** Quantas fotos e documentos estão na fila para envio. */
  anexos?: number;
  /** Os anexos guardados ainda estão sendo lidos: a contagem não vale. */
  carregandoAnexos?: boolean;
};

export type EstadoRascunho = {
  chave: string | null;
  recuperadoDe: string | null;
  salvoEm: string | null;
  falhou: boolean;
  /** Salvou no sistema: o rascunho não serve mais. */
  limpar: () => void;
  /** Joga fora o rascunho e volta o formulário ao que era ao abrir. */
  recomecar: () => void;
};

type Sessao = { chave: string; base: Campos; pular: boolean; recuperou: boolean; mexeu: boolean; anexos: number };

/**
 * Guarda o formulário no aparelho a cada mudança e devolve ao reabrir. Fechar
 * no X, recarregar, cair a internet ou vencer a sessão não perde nada.
 */
export function useRascunho<T extends object>({
  escopo, alvo, titulo, ativo, dados, aplicar, passo = 0, aplicarPasso, semGuardar = [], anexos = 0,
  carregandoAnexos = false,
}: Opcoes<T>): EstadoRascunho {
  const { empresaId, usuario } = useEmpresaAtiva();
  const chave = ativo && alvo !== null && alvo !== undefined ? `${prefixoDoEscopo(usuario, empresaId, escopo)}${alvo}` : null;
  const sessao = useRef<Sessao | null>(null);
  const [recuperadoDe, setRecuperadoDe] = useState<string | null>(null);
  const [salvoEm, setSalvoEm] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);

  const guardaveis = Object.fromEntries(Object.entries(dados).filter(([campo]) => !semGuardar.includes(campo))) as Campos;
  const assinatura = JSON.stringify(guardaveis);

  useEffect(() => {
    setRecuperadoDe(null);
    setSalvoEm(null);
    setFalhou(false);
    sessao.current = null;
    if (!chave) return;

    const guardado = lerRascunho(chave);
    const atual: Sessao = { chave, base: guardaveis, pular: false, recuperou: false, mexeu: false, anexos: guardado?.anexos ?? 0 };
    sessao.current = atual;

    if (guardado) {
      const juntos = mesclar(guardaveis, guardado);
      if (!iguais(juntos, guardaveis) || guardado.anexos > 0) {
        atual.pular = true;
        atual.recuperou = true;
        setRecuperadoDe(guardado.salvoEm);
        setSalvoEm(guardado.salvoEm);
        aplicar({ ...dados, ...juntos } as T);
        aplicarPasso?.(guardado.passo);
      } else {
        apagarRascunho(chave);
      }
    }

    // O que muda antes de a pessoa tocar em algo é o sistema preenchendo valores
    // automáticos: faz parte do ponto de partida, não é rascunho.
    const tocou = () => {
      atual.mexeu = true;
    };
    const sinais = ['pointerdown', 'keydown', 'input', 'change'];
    sinais.forEach((sinal) => window.addEventListener(sinal, tocou, true));
    return () => sinais.forEach((sinal) => window.removeEventListener(sinal, tocou, true));
    // Só ao abrir outro formulário: os dados do momento são o ponto de partida.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);

  useEffect(() => {
    const atual = sessao.current;
    if (!chave || !atual || atual.chave !== chave) return;
    if (atual.pular) {
      // Este efeito roda junto com o da abertura, ainda com os dados antigos.
      atual.pular = false;
      return;
    }
    if (!carregandoAnexos) atual.anexos = anexos;
    if (!atual.mexeu && !atual.recuperou && atual.anexos === 0) {
      atual.base = guardaveis;
      return;
    }
    if (iguais(guardaveis, atual.base) && atual.anexos === 0) {
      apagarRascunho(chave);
      setSalvoEm(null);
      return;
    }
    const agora = new Date().toISOString();
    const ok = gravarRascunho(chave, { versao: 2, titulo, base: atual.base, dados: guardaveis, passo, anexos: atual.anexos, salvoEm: agora });
    setFalhou(!ok);
    if (ok) setSalvoEm(agora);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, assinatura, passo, anexos, carregandoAnexos]);

  function limpar() {
    if (chave) apagarRascunho(chave);
    sessao.current = null;
    setSalvoEm(null);
    setRecuperadoDe(null);
  }

  function recomecar() {
    const base = sessao.current?.base;
    if (chave) apagarRascunho(chave);
    setRecuperadoDe(null);
    setSalvoEm(null);
    if (base) aplicar({ ...dados, ...base } as T);
    aplicarPasso?.(0);
  }

  return { chave, recuperadoDe, salvoEm, falhou, limpar, recomecar };
}
