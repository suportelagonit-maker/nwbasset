'use client';

import { useEffect } from 'react';

import { BUILD_VERSION } from '@/lib/build-version';
import { esquecerInventarios } from '@/lib/inventarios-offline';

/**
 * Registra o service worker (public/sw.js) depois que a página carrega.
 * É ele que torna o sistema instalável como aplicativo, avisa quando falta
 * rede e guarda a página de contagem sem internet.
 */
export default function RegistrarServiceWorker() {
  useEffect(() => {
    // Sessão encerrada: o aparelho pode trocar de mãos.
    if (window.location.pathname === '/login') {
      esquecerInventarios();
    }

    if (!('serviceWorker' in navigator)) {
      return;
    }

    const registrar = () => {
      navigator.serviceWorker
        .register('/sw.js', { scope: '/' })
        .then(() => navigator.serviceWorker.ready)
        .then((registro) => {
          // Os arquivos mudam de nome a cada versão: a página guardada
          // precisa ser refeita junto.
          registro.active?.postMessage({ tipo: 'guardar-contagem-offline', versao: BUILD_VERSION || 'desenvolvimento' });
        })
        .catch(() => {
          // Sem service worker o sistema continua funcionando online.
        });
    };

    if (document.readyState === 'complete') {
      registrar();
    } else {
      window.addEventListener('load', registrar, { once: true });
      return () => window.removeEventListener('load', registrar);
    }
  }, []);

  return null;
}
