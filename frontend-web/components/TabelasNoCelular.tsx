'use client';

import { useEffect } from 'react';

/**
 * No celular, cada linha das tabelas de cadastro vira um cartão (CSS em
 * globals.css, ".tabela-cartoes"). Para o cartão dizer o que é cada valor,
 * esta peça copia o título da coluna para o `data-rotulo` da célula.
 *
 * Fica num lugar só, em vez de em cada uma das telas, para que tabela nova já
 * nasça legível no telefone. Ficam de fora as tabelas com largura mínima
 * própria (memória de cálculo, CIAP): são séries de meses, que se leem melhor
 * rolando de lado.
 */
function rotular(raiz: ParentNode) {
  raiz.querySelectorAll<HTMLTableElement>('.overflow-x-auto > table.border-collapse').forEach((tabela) => {
    const titulos = Array.from(tabela.querySelectorAll('thead th')).map((th) =>
      (th.textContent ?? '').replace(/[▲▼↕]/g, '').trim(),
    );
    tabela.classList.add('tabela-cartoes');

    tabela.querySelectorAll<HTMLTableRowElement>('tbody > tr').forEach((linha) => {
      Array.from(linha.cells).forEach((celula, indice) => {
        // Linha de aviso ("Carregando", "Nenhum registro") ocupa tudo.
        const rotulo = celula.colSpan > 1 ? '' : (titulos[indice] ?? '');
        if (celula.dataset.rotulo !== rotulo) {
          celula.dataset.rotulo = rotulo;
        }
      });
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

    agendar();
    observador.observe(document.body, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(quadro);
      observador.disconnect();
    };
  }, []);

  return null;
}
