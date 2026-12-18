'use client';

import { useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';

import { formatarValor, mascararValor, paraCanonico } from '@/lib/moeda';

type Props = {
  /** Valor como vai para o servidor: "1190.10". */
  value: string;
  onChange: (valor: string) => void;
  simbolo?: string;
  /** Casas depois da vírgula (a cotação usa mais de duas). */
  casas?: number;
  disabled?: boolean;
  placeholder?: string;
};

/** Campo de dinheiro no formato brasileiro: põe os pontos enquanto digita e completa os centavos ao sair. */
export default function CampoValor({ value, onChange, simbolo = 'R$', casas = 2, disabled, placeholder = '0,00' }: Props) {
  const [digitando, setDigitando] = useState<string | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const aDireita = useRef<number | null>(null);

  // Os pontos mudam o tamanho do texto: mantém o cursor no mesmo algarismo.
  useLayoutEffect(() => {
    if (aDireita.current === null || !campo.current) return;
    const posicao = Math.max(0, campo.current.value.length - aDireita.current);
    campo.current.setSelectionRange(posicao, posicao);
    aDireita.current = null;
  });

  function aoDigitar(evento: ChangeEvent<HTMLInputElement>) {
    const { value: bruto, selectionStart } = evento.target;
    const { data, inputType } = evento.nativeEvent as InputEvent;
    const cursor = selectionStart ?? bruto.length;
    let texto = bruto;

    if (data?.endsWith('.')) {
      // Teclado numérico sem vírgula: o ponto digitado é a vírgula.
      texto = `${bruto.slice(0, cursor - 1)},${bruto.slice(cursor)}`;
    } else if ((!inputType || inputType === 'insertFromPaste') && /^\D*\d+\.\d{1,2}$/.test(bruto.trim())) {
      // Colado como 1190.10.
      texto = bruto.replace('.', ',');
    }

    const novo = mascararValor(texto, casas);
    aDireita.current = bruto.length - cursor;
    setDigitando(novo);
    onChange(paraCanonico(novo));
  }

  return (
    <span className="campo-valor">
      <span aria-hidden="true">{simbolo}</span>
      <input
        ref={campo}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className="admin-input"
        value={digitando ?? formatarValor(value, casas)}
        onFocus={() => setDigitando(formatarValor(value, casas))}
        onChange={aoDigitar}
        onBlur={() => setDigitando(null)}
        disabled={disabled}
        placeholder={placeholder}
      />
    </span>
  );
}
