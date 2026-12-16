<?php

namespace App\Domain\Depreciation\Controllers;

use App\Domain\Depreciation\Models\MetodoDepreciacao;
use App\Domain\Depreciation\Requests\StoreMetodoDepreciacaoRequest;
use App\Domain\Depreciation\Requests\UpdateMetodoDepreciacaoRequest;
use App\Domain\Depreciation\Resources\MetodoDepreciacaoResource;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MetodoDepreciacaoController extends Controller
{
    public function index(Request $request)
    {
        $query = MetodoDepreciacao::query()->orderBy('nome')->orderBy('id');

        if ($request->filled('codigo')) {
            $query->where('codigo', $request->string('codigo')->toString());
        }

        return MetodoDepreciacaoResource::collection($query->paginate($request->integer('per_page', 15)));
    }

    public function store(StoreMetodoDepreciacaoRequest $request): MetodoDepreciacaoResource
    {
        $this->somenteSuperAdmin($request);
        $metodo = MetodoDepreciacao::query()->create($request->validated());

        return new MetodoDepreciacaoResource($metodo);
    }

    public function show(MetodoDepreciacao $metodoDepreciacao): MetodoDepreciacaoResource
    {
        return new MetodoDepreciacaoResource($metodoDepreciacao);
    }

    public function update(
        UpdateMetodoDepreciacaoRequest $request,
        MetodoDepreciacao $metodoDepreciacao
    ): MetodoDepreciacaoResource {
        $this->somenteSuperAdmin($request);
        $metodoDepreciacao->update($request->validated());

        return new MetodoDepreciacaoResource($metodoDepreciacao->fresh());
    }

    public function destroy(Request $request, MetodoDepreciacao $metodoDepreciacao): JsonResponse
    {
        $this->somenteSuperAdmin($request);
        app(\App\Domain\MultiCompany\Services\VinculosService::class)->garantirSemVinculos($metodoDepreciacao);
        $metodoDepreciacao->delete();

        return response()->json(['message' => 'Método de depreciação removido com sucesso.']);
    }

    /** Os metodos valem para todas as empresas: uma nao pode mudar o calculo da outra. */
    private function somenteSuperAdmin(Request $request): void
    {
        abort_unless((bool) $request->user()?->isSuperAdmin(), 403, 'Somente o super administrador altera os métodos de depreciação.');
    }
}
