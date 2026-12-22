'use client';

export default function BotaoImprimir() {
  return (
    <button type="button" className="admin-btn-primary" onClick={() => window.print()}>
      Imprimir ou salvar PDF
    </button>
  );
}
