<?php

namespace App\Domain\AssetRegistry\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BemPatrimonialResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'empresa_id' => $this->empresa_id,
            'filial_id' => $this->filial_id,
            'unidade_administrativa_id' => $this->unidade_administrativa_id,
            'departamento_id' => $this->departamento_id,
            'local_id' => $this->local_id,
            'responsavel_id' => $this->responsavel_id,
            'numero_tombo' => $this->numero_tombo,
            'numero_serie' => $this->numero_serie,
            'nome' => $this->nome,
            'descricao' => $this->descricao,
            'categoria' => $this->categoria,
            'tipo_produto_id' => $this->tipo_produto_id,
            'marca' => $this->marca,
            'modelo' => $this->modelo,
            'data_aquisicao' => $this->data_aquisicao,
            'data_inicio_uso' => $this->data_inicio_uso,
            'valor_aquisicao' => $this->valor_aquisicao,
            'moeda' => $this->moeda,
            'valor_moeda' => $this->valor_moeda,
            'cotacao' => $this->cotacao,
            'valor_residual' => $this->valor_residual,
            'vida_util_anos' => $this->vida_util_anos,
            'status_bem' => $this->status_bem,
            'estado_conservacao' => $this->estado_conservacao,
            'conta_contabil' => $this->conta_contabil,
            'centro_custo' => $this->centro_custo,
            'forma_aquisicao' => $this->forma_aquisicao,
            'doador' => $this->doador,
            'termo' => $this->whenLoaded('itemTermoAtivo', fn () => $this->resource->termoAtivo()),
            'imagem_principal_url' => $this->whenLoaded('imagens', fn () => $this->imagens->first()?->url),
            'imagens' => BemPatrimonialImagemResource::collection($this->whenLoaded('imagens')),
            'documentos' => BemPatrimonialDocumentoResource::collection($this->whenLoaded('documentos')),
            'created_at' => $this->created_at,
            'updated_at' => $this->updated_at,
        ];
    }
}
