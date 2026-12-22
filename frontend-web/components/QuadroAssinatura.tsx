'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';

const LARGURA = 1000;
const ALTURA = 400;

/** Quadro para assinar com o dedo. Devolve PNG transparente, ou null enquanto está vazio. */
export default function QuadroAssinatura({ onMudar }: { onMudar: (imagem: string | null) => void }) {
  const tela = useRef<HTMLCanvasElement>(null);
  const ultimo = useRef<{ x: number; y: number } | null>(null);
  const tinta = useRef(0);
  const [vazio, setVazio] = useState(true);

  useEffect(() => {
    const desenho = tela.current?.getContext('2d');
    if (!desenho) return;
    desenho.lineWidth = 7;
    desenho.lineCap = 'round';
    desenho.lineJoin = 'round';
    desenho.strokeStyle = '#14233f';
  }, []);

  function ponto(evento: PointerEvent<HTMLCanvasElement>) {
    const area = evento.currentTarget.getBoundingClientRect();
    return { x: ((evento.clientX - area.left) / area.width) * LARGURA, y: ((evento.clientY - area.top) / area.height) * ALTURA };
  }

  function riscar(evento: PointerEvent<HTMLCanvasElement>) {
    const desenho = tela.current?.getContext('2d');
    if (!ultimo.current || !desenho) return;
    const atual = ponto(evento);
    desenho.beginPath();
    desenho.moveTo(ultimo.current.x, ultimo.current.y);
    desenho.lineTo(atual.x, atual.y);
    desenho.stroke();
    tinta.current += Math.hypot(atual.x - ultimo.current.x, atual.y - ultimo.current.y);
    ultimo.current = atual;
  }

  function soltar() {
    if (!ultimo.current) return;
    ultimo.current = null;
    // Um toque sem querer não é assinatura.
    const assinou = tinta.current > 250;
    setVazio(tinta.current === 0);
    onMudar(assinou ? (tela.current?.toDataURL('image/png') ?? null) : null);
  }

  return (
    <div>
      <div className="quadro-assinatura">
        <canvas
          ref={tela}
          width={LARGURA}
          height={ALTURA}
          role="img"
          aria-label="Quadro para assinar com o dedo"
          onPointerDown={(evento) => { evento.preventDefault(); evento.currentTarget.setPointerCapture(evento.pointerId); ultimo.current = ponto(evento); setVazio(false); }}
          onPointerMove={riscar}
          onPointerUp={soltar}
          onPointerCancel={soltar}
        />
        {vazio ? <span aria-hidden="true">Assine aqui com o dedo</span> : null}
      </div>
      <button
        type="button"
        className="admin-btn-secondary mt-2"
        disabled={vazio}
        onClick={() => { tela.current?.getContext('2d')?.clearRect(0, 0, LARGURA, ALTURA); tinta.current = 0; setVazio(true); onMudar(null); }}
      >
        Limpar e assinar de novo
      </button>
    </div>
  );
}
