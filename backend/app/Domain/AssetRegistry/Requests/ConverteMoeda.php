<?php

namespace App\Domain\AssetRegistry\Requests;

use App\Domain\AssetRegistry\Models\BemPatrimonial;
use Illuminate\Validation\Rule;

/** Valor em outra moeda: quem faz a conta em reais e o servidor, nao a tela. */
trait ConverteMoeda
{
    protected function prepareForValidation(): void
    {
        if (! $this->has('moeda')) {
            return;
        }

        $moeda = $this->input('moeda') ?: 'BRL';

        if ($moeda === 'BRL') {
            $this->merge(['moeda' => 'BRL', 'valor_moeda' => null, 'cotacao' => null]);

            return;
        }

        $valor = $this->input('valor_moeda');
        $cotacao = $this->input('cotacao');

        if (is_numeric($valor) && is_numeric($cotacao)) {
            $this->merge(['valor_aquisicao' => round((float) $valor * (float) $cotacao, 2)]);
        }
    }

    /** @return array<string, array<int, mixed>> */
    private function regrasDeMoeda(): array
    {
        $estrangeira = fn (): bool => $this->has('moeda') && $this->input('moeda') !== 'BRL';

        return [
            'moeda' => ['sometimes', 'string', Rule::in(BemPatrimonial::MOEDAS)],
            'valor_moeda' => [Rule::requiredIf($estrangeira), 'nullable', 'numeric', 'min:0', 'max:9999999999999'],
            'cotacao' => [Rule::requiredIf($estrangeira), 'nullable', 'numeric', 'gt:0', 'max:99999999'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'moeda.in' => 'Escolha uma moeda da lista.',
            'valor_moeda.required' => 'Informe o valor na moeda escolhida.',
            'cotacao.required' => 'Informe a cotação do dia da compra.',
            'cotacao.gt' => 'A cotação precisa ser maior que zero.',
        ];
    }
}
