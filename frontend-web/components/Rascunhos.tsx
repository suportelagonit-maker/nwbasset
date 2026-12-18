'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

import { useEmpresaAtiva } from '@/components/SeletorEmpresa';
import SystemConfirmDialog from '@/components/SystemConfirmDialog';
import type { EstadoRascunho } from '@/hooks/use-rascunho';
import { apagarRascunho, EVENTO_RASCUNHOS, listarRascunhos, prefixoDoEscopo, type RascunhoListado } from '@/lib/rascunhos';

const quando = (iso: string) => {
  const data = new Date(iso);
  const hora = data.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return data.toDateString() === new Date().toDateString() ? `hoje às ${hora}` : `${data.toLocaleDateString('pt-BR')} às ${hora}`;
};

function useOnline() {
  return useSyncExternalStore(
    (aviso) => {
      window.addEventListener('online', aviso);
      window.addEventListener('offline', aviso);
      return () => {
        window.removeEventListener('online', aviso);
        window.removeEventListener('offline', aviso);
      };
    },
    () => navigator.onLine,
    () => true,
  );
}

/** Dentro do formulário: diz que está guardado, e de onde veio o que já apareceu preenchido. */
export function AvisoRascunho({ rascunho, aoRecomecar }: { rascunho: EstadoRascunho; aoRecomecar?: () => void }) {
  const online = useOnline();
  if (!rascunho.chave) return null;

  const situacao = rascunho.falhou
    ? 'Este aparelho não deixou guardar o rascunho. Salve antes de fechar.'
    : !online
      ? 'Sem internet. O que você digita fica guardado neste aparelho; salve quando a conexão voltar.'
      : rascunho.salvoEm
        ? `Rascunho guardado ${quando(rascunho.salvoEm)}.`
        : 'O que você preencher fica guardado, mesmo se fechar ou cair a internet.';
  const alerta = rascunho.falhou || !online;

  return (
    <div role="status" className={`aviso-rascunho ${alerta ? 'aviso-rascunho--alerta' : ''}`}>
      <span>
        {rascunho.recuperadoDe ? <b>Continuando de onde você parou. </b> : null}
        {situacao}
      </span>
      {rascunho.recuperadoDe ? (
        <button type="button" onClick={() => { rascunho.recomecar(); aoRecomecar?.(); }}>
          Começar do zero
        </button>
      ) : null}
    </div>
  );
}

/** Na lista: o que ficou pela metade, com o caminho de volta. */
export function RascunhosPendentes({ escopo, oculto, onAbrir }: { escopo: string; oculto: boolean; onAbrir: (alvo: string) => void }) {
  const { empresaId, usuario } = useEmpresaAtiva();
  const prefixo = prefixoDoEscopo(usuario, empresaId, escopo);
  const [lista, setLista] = useState<RascunhoListado[]>([]);
  const [descartar, setDescartar] = useState<RascunhoListado | null>(null);

  useEffect(() => {
    if (oculto) return;
    const ler = () => setLista(listarRascunhos(prefixo));
    ler();
    window.addEventListener(EVENTO_RASCUNHOS, ler);
    window.addEventListener('storage', ler);
    return () => {
      window.removeEventListener(EVENTO_RASCUNHOS, ler);
      window.removeEventListener('storage', ler);
    };
  }, [prefixo, oculto]);

  if (oculto || lista.length === 0) return null;

  return (
    <>
      <ul className="rascunhos-pendentes" aria-label="Rascunhos">
        {lista.map((item) => (
          <li key={item.chave}>
            <span>
              <b>Rascunho: {item.titulo}</b>
              <small>Guardado {quando(item.salvoEm)}. Ainda não foi salvo no sistema.</small>
            </span>
            <span className="rascunhos-pendentes__acoes">
              <button type="button" className="admin-btn-primary" onClick={() => onAbrir(item.alvo)}>Continuar</button>
              <button type="button" className="admin-btn-secondary" onClick={() => setDescartar(item)}>Descartar</button>
            </span>
          </li>
        ))}
      </ul>
      <SystemConfirmDialog
        open={descartar !== null}
        title="Descartar rascunho"
        description={`"${descartar?.titulo ?? ''}" será apagado deste aparelho.`}
        confirmLabel="Descartar"
        onCancel={() => setDescartar(null)}
        onConfirm={() => {
          if (descartar) apagarRascunho(descartar.chave);
          setDescartar(null);
        }}
      />
    </>
  );
}
