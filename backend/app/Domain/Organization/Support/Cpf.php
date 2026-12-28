<?php

namespace App\Domain\Organization\Support;

class Cpf
{
    public static function digitos(string $valor): string
    {
        return (string) preg_replace('/\D/', '', $valor);
    }

    public static function formatar(string $valor): string
    {
        return (string) preg_replace('/^(\d{3})(\d{3})(\d{3})(\d{2})$/', '$1.$2.$3-$4', self::digitos($valor));
    }

    /** Aceita so numeros e a pontuacao de CPF: "Ana 111..." nao e CPF. */
    public static function valido(string $valor): bool
    {
        $cpf = self::digitos($valor);

        if (! preg_match('/^[\d.\-\s]+$/', $valor) || strlen($cpf) !== 11 || preg_match('/^(\d)\1{10}$/', $cpf)) {
            return false;
        }

        foreach ([9, 10] as $posicao) {
            $soma = 0;

            for ($i = 0; $i < $posicao; $i++) {
                $soma += (int) $cpf[$i] * ($posicao + 1 - $i);
            }

            if ((int) $cpf[$posicao] !== ($soma * 10) % 11 % 10) {
                return false;
            }
        }

        return true;
    }
}
