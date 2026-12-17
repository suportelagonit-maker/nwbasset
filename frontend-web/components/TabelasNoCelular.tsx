'use client';

import { useEffect } from 'react';

/**
 * No celular, cada linha das tabelas de cadastro vira um cartão (CSS em
 * globals.css, ".tabela-cartoes"). Para o cartão dizer o que é cada valor,
 * esta peça copia o título da coluna para o `data-rotulo` da célula.
 *
 * O cartão mostra só o que serve para reconhecer o registro; as colunas de
 * SECUNDARIOS ficam atrás da seta de detalhes.
 *
 * Fica num lugar só, em vez de em cada uma das telas, para que tabela nova já
 * nasça legível no telefone. Ficam de fora as tabelas com largura mínima
 * própria (memória de cálculo, CIAP): são séries de meses, que se leem melhor
 * rolando de lado.
 */
const SECUNDARIOS = new Set([
  'ativo',
  'base',
  'código',
  'código de barras',
  'cnpj',
  'contato',
  'criado em',
  'depreciação',
  'depreciável',
  'descrição',
  'empresa',
  'estrutura',
  'filial',
  'filial / unidade',
  'id / código',
  'inventário',
  'método',
  'observações',
  'permissões',
  'último acesso',
  'valor residual',
  'valores do ativo',
  'vigência',
]);

function alternar(linha: HTMLTableRowElement) {
  const abrir = linha.dataset.aberto === undefined;
  linha.toggleAttribute('data-aberto', abrir);
  const seta = linha.querySelector('.tabela-detalhes');
  seta?.setAttribute('aria-expanded', String(abrir));
  seta?.setAttribute('aria-label', abrir ? 'Ocultar detalhes' : 'Mostrar detalhes');
}

/** "coluna": secundária em todos os registros (some também no tablet); "valor": só neste. */
function marcar(celula: HTMLElement, tipo: 'coluna' | 'valor' | null) {
  if (tipo) {
    celula.dataset.secundario = tipo;
  } else {
    delete celula.dataset.secundario;
  }
}

function rotular(raiz: ParentNode) {
  raiz.querySelectorAll<HTMLTableElement>('.overflow-x-auto > table.border-collapse').forEach((tabela) => {
    const titulos = Array.from(tabela.querySelectorAll<HTMLElement>('thead th')).map((th, indice) => {
      const titulo = (th.textContent ?? '').replace(/[▲▼↕]/g, '').trim();
      marcar(th, indice > 0 && SECUNDARIOS.has(titulo.toLowerCase()) ? 'coluna' : null);
      return titulo;
    });
    tabela.classList.add('tabela-cartoes');

    tabela.querySelectorAll<HTMLTableRowElement>('tbody > tr').forEach((linha) => {
      let recolhe = false;
      Array.from(linha.cells).forEach((celula, indice) => {
        // Linha de aviso ("Carregando", "Nenhum registro") ocupa tudo.
        const rotulo = celula.colSpan > 1 ? '' : (titulos[indice] ?? '');
        if (celula.dataset.rotulo !== rotulo) {
          celula.dataset.rotulo = rotulo;
        }
        // Situação normal não é notícia: só aparece no cartão quando foge dela.
        const normal = rotulo === 'Status' && /^(ativo|vinculada|em estoque)/i.test((celula.textContent ?? '').trim());
        const coluna = indice > 0 && SECUNDARIOS.has(rotulo.toLowerCase());
        marcar(celula, coluna ? 'coluna' : normal ? 'valor' : null);
        recolhe ||= coluna || normal;
      });

      linha.toggleAttribute('data-recolhe', recolhe);
      const seta = linha.querySelector('.tabela-detalhes');
      if (recolhe && !seta) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.className = 'tabela-detalhes';
        botao.setAttribute('aria-expanded', String(linha.dataset.aberto !== undefined));
        botao.setAttribute('aria-label', 'Mostrar detalhes');
        linha.cells[0].appendChild(botao);
      } else if (!recolhe && seta) {
        seta.remove();
      }
    });
  });
}

export default function TabelasNoCelular() {
  useEffect(() => {
    let quadro = 0;
    const agendar = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => rotular(document));
    };
    const observador = new MutationObserver(agendar);

    // Tocar no título do cartão ou na seta abre os detalhes.
    const aoTocar = (evento: MouseEvent) => {
      if (!(evento.target instanceof Element) || !window.matchMedia('(max-width: 767px)').matches) {
        return;
      }
      const celula = evento.target.closest('.tabela-cartoes tr[data-recolhe] > td:first-child');
      const controle = evento.target.closest('a, button, input, select, label');
      if (celula && (!controle || controle.classList.contains('tabela-detalhes'))) {
        alternar(celula.parentElement as HTMLTableRowElement);
      }
    };

    agendar();
    observador.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', aoTocar);

    return () => {
      cancelAnimationFrame(quadro);
      observador.disconnect();
      document.removeEventListener('click', aoTocar);
    };
  }, []);

  return null;
}
