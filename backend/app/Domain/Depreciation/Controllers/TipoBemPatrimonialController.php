<?php

namespace App\Domain\Depreciation\Controllers;

use App\Domain\Depreciation\Models\TipoBemPatrimonial;
use App\Domain\Depreciation\Resources\TipoBemPatrimonialResource;
use App\Domain\Depreciation\Requests\StoreTipoBemPatrimonialRequest;
use App\Domain\Depreciation\Requests\UpdateTipoBemPatrimonialRequest;
use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Depreciation\Services\DepreciacaoService;
use App\Domain\Depreciation\Services\TiposBensPadraoService;
use App\Http\Controllers\Controller;
use App\Domain\AssetRegistry\Models\TipoProduto;
use Illuminate\Http\Request;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

class TipoBemPatrimonialController extends Controller
{
    public function __construct(
        private readonly TiposBensPadraoService $tiposPadrao,
        private readonly DepreciacaoService $depreciacaoService,
    ) {
    }

    public function index(Request $request)
    {
        $empresaId = (int) $request->attributes->get('empresa_id');

        if (! Schema::hasTable('tipos_bens_patrimoniais')) {
            $data = collect($this->tiposPadrao->nomes($empresaId))->map(static fn (string $nome): array => [
                'id' => null,
                'empresa_id' => $empresaId,
                'nome' => $nome,
                'created_at' => null,
                'updated_at' => null,
            ])->values();

            return response()->json(['data' => $data]);
        }

        $this->tiposPadrao->sincronizar($empresaId);

        $query = TipoBemPatrimonial::query()
            ->where('empresa_id', $empresaId)
            ->orderBy('nome');

        if ($request->filled('nome')) {
            $query->where('nome', 'ilike', '%' . trim((string) $request->input('nome')) . '%');
        }

        return TipoBemPatrimonialResource::collection($query->get());
    }

    public function store(StoreTipoBemPatrimonialRequest $request)
    {
        if (! Schema::hasTable('tipos_bens_patrimoniais')) {
            return response()->json(['message' => 'Tabela tipos_bens_patrimoniais não existe. Rode as migrations.'], 400);
        }

        $payload = $request->validated();
        $payload['empresa_id'] = (int) $request->attributes->get('empresa_id');

        $tipo = TipoBemPatrimonial::query()->create($payload);
        $this->depreciacaoService->obterOuCriarRegraPadraoPorTipoBem((int) $tipo->empresa_id, $tipo->nome);

        return new TipoBemPatrimonialResource($tipo);
    }

    public function update(UpdateTipoBemPatrimonialRequest $request, TipoBemPatrimonial $tipo_bem)
    {
        if (! Schema::hasTable('tipos_bens_patrimoniais')) {
            return response()->json(['message' => 'Tabela tipos_bens_patrimoniais não existe. Rode as migrations.'], 400);
        }

        if ((int) $tipo_bem->empresa_id !== (int) $request->attributes->get('empresa_id')) {
            abort(403, 'Acesso negado a tipo de bem de outra empresa.');
        }

        $tipo_bem->update($request->validated());

        return new TipoBemPatrimonialResource($tipo_bem);
    }

    public function destroy(Request $request, TipoBemPatrimonial $tipo_bem)
    {
        if (! Schema::hasTable('tipos_bens_patrimoniais')) {
            return response()->json(['message' => 'Tabela tipos_bens_patrimoniais não existe. Rode as migrations.'], 400);
        }

        if ((int) $tipo_bem->empresa_id !== (int) $request->attributes->get('empresa_id')) {
            abort(403, 'Acesso negado a tipo de bem de outra empresa.');
        }

        // A regra que o sistema criou sozinho, e ninguem mexeu, nao prende um
        // tipo cadastrado por engano: sai junto com ele.
        $emUso = BemPatrimonial::query()
            ->where('empresa_id', $tipo_bem->empresa_id)
            ->whereRaw(TiposBensPadraoService::semAcento('categoria'), [TiposBensPadraoService::normalizar($tipo_bem->nome)])
            ->exists();
        $automaticas = $tipo_bem->regrasDepreciacao()
            ->where('observacoes', DepreciacaoService::OBSERVACAO_TIPO_NOVO)
            ->whereNull('atualizado_por')
            ->whereColumn('updated_at', 'created_at');

        if ($tipo_bem->regrasDepreciacao()->count() > ($emUso ? 0 : (clone $automaticas)->count())) {
            return response()->json([
                'message' => 'Não é possível excluir: existem regras de depreciação vinculadas a este tipo de bem.',
            ], 409);
        }

        if (Schema::hasTable('tipos_produtos') && TipoProduto::query()
            ->where('empresa_id', $tipo_bem->empresa_id)
            ->where('tipo_bem_id', $tipo_bem->id)
            ->exists()) {
            return response()->json([
                'message' => 'Não é possível excluir: existem tipos de produto vinculados a este tipo de bem.',
            ], 409);
        }

        try {
            DB::transaction(function () use ($tipo_bem, $automaticas): void {
                $automaticas->delete();
                $tipo_bem->delete();
            });
        } catch (QueryException $exception) {
            return response()->json([
                'message' => 'Não foi possível excluir. Remova os vínculos antes de tentar novamente.',
            ], 409);
        }

        return response()->json(['message' => 'Tipo de bem excluído com sucesso.']);
    }
}
