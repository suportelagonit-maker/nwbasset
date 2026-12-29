<?php

namespace App\Domain\AssetMovements\Requests;

use Illuminate\Validation\Rule;

/** Transferencia de um ou mais bens: a origem e onde cada um esta agora. */
class MoverBensRequest extends BaseBemMovimentacaoRequest
{
    public function rules(): array
    {
        $destino = $this->input('destino_empresa_id');

        return [
            'bens' => ['required', 'array', 'min:1', 'max:100'],
            'bens.*' => ['required', 'integer', 'distinct', Rule::exists('bens_patrimoniais', 'id')->where('empresa_id', $this->attributes->get('empresa_id'))],
            'destino_empresa_id' => $this->empresaRule(),
            // Vazio na mesma empresa: cada bem continua onde esta, so muda a pessoa.
            'destino_local_id' => [Rule::requiredIf((int) $destino !== (int) $this->attributes->get('empresa_id')), 'nullable', 'integer', Rule::exists('locais', 'id')->where('empresa_id', $destino)],
            'destino_responsavel_id' => ['nullable', 'integer', Rule::exists('responsaveis', 'id')->where('empresa_id', $destino)->where('status', 'ativo')],
            'data_transferencia' => ['required', 'date_format:Y-m-d', 'before_or_equal:today'],
            'motivo' => ['required', 'string', 'max:150'],
            'observacoes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    public function messages(): array
    {
        return [
            'bens.required' => 'Escolha pelo menos um bem.',
            'bens.*.exists' => 'Um dos bens escolhidos não está mais nesta empresa. Atualize a tela.',
            'destino_local_id.*' => 'Escolha o local de destino.',
            'destino_responsavel_id.*' => 'Escolha uma pessoa ativa da empresa de destino.',
            'data_transferencia.*' => 'Informe a data da transferência, que não pode ser no futuro.',
            'motivo.required' => 'Escreva o motivo da transferência.',
        ];
    }
}
