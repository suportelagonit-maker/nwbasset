'use client';

import { BrowserQRCodeSvgWriter } from '@zxing/browser';
import { useEffect, useRef, useState } from 'react';

/** QR Code para a pessoa assinar no próprio celular. */
export default function QrAssinatura({ endereco, nome, expiraEm }: { endereco: string; nome: string; expiraEm: string }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    const desenho = new BrowserQRCodeSvgWriter().write(endereco, 240, 240);
    desenho.setAttribute('viewBox', '0 0 240 240');
    desenho.setAttribute('aria-hidden', 'true');
    caixa.current?.replaceChildren(desenho);
  }, [endereco]);

  const validade = new Date(expiraEm).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="qr-assinatura">
      <div ref={caixa} role="img" aria-label="QR Code para assinar o termo" className="qr-assinatura__codigo" />
      <p><b>{nome}</b> aponta a câmera do próprio celular, confirma o CPF e assina com o dedo. Esta tela avisa quando terminar.</p>
      <p className="text-[12.5px] text-[var(--muted)]">Vale até {validade}. Quem assina com este link é a própria pessoa: não assine por ela.</p>
      <div className="flex w-full flex-wrap gap-2 [&>*]:flex-1">
        <button type="button" className="admin-btn-secondary" onClick={() => { void navigator.clipboard?.writeText(endereco).then(() => setCopiado(true)).catch(() => undefined); }}>{copiado ? 'Link copiado' : 'Copiar link'}</button>
        <a className="admin-btn-secondary" href={endereco} target="_blank" rel="noreferrer">Assinar neste aparelho</a>
      </div>
    </div>
  );
}
