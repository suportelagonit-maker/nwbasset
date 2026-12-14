'use client';

import { useEffect, useRef } from 'react';

/**
 * Fecha uma janela (modal) com a tecla Esc, chamando o mesmo handler do botão
 * "Fechar" — assim a confirmação de "dados não salvos" continua valendo.
 *
 * Fica fora quando `enabled` é falso (janela fechada, ou outra camada aberta
 * por cima, como a confirmação ou o leitor de etiqueta, que tratam o próprio Esc).
 */
export function useEscapeToClose(enabled: boolean, onClose: () => void) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!enabled) {
      return;
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) {
        return;
      }
      event.preventDefault();
      onCloseRef.current();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [enabled]);
}
