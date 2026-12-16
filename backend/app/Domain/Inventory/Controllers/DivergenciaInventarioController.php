<?php

namespace App\Domain\Inventory\Controllers;

use App\Domain\Audit\Services\LogOperacaoPatrimonialService;
use App\Domain\Inventory\Models\DivergenciaInventario;
use App\Domain\Inventory\Requests\StoreDivergenciaInventarioRequest;
use App\Domain\Inventory\Requests\UpdateDivergenciaInventarioRequest;
use App\Domain\Inventory\Resources\DivergenciaInventarioResource;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DivergenciaInventarioController extends Controller
{
    public function index(Request $request)
    {
        $query = DivergenciaInventario::query()
            ->with('tratadaPor:id,nome')
            // As pendentes primeiro: sao as que pedem acao.
            ->orderByRaw("CASE WHEN situacao = 'PENDENTE' THEN 0 ELSE 1 END")
            ->orderByDesc('id');
        $this->empresaContext()->aplicarFiltroEmpresaPorRelacao($query, 'inventario');

        if ($request->filled('inventario_id')) {
            $query->where('inventario_id', $request->integer('inventario_id'));
        }

        if ($request->filled('bem_patrimonial_id')) {
            $query->where('bem_patrimonial_id', $request->integer('bem_patrimonial_id'));
        }

        if ($request->filled('tipo_divergencia')) {
            $query->where('tipo_divergencia', $request->string('tipo_divergencia')->toString());
        }

        if ($request->filled('situacao')) {
            $query->where('situacao', $request->string('situacao')->toString());
        }

        return DivergenciaInventarioResource::collection($query->paginate($request->integer('per_page', 15)));
    }

    public function store(StoreDivergenciaInventarioRequest $request): DivergenciaInventarioResource
    {
        $divergencia = DivergenciaInventario::query()->create([
            ...$request->validated(),
            'origem' => DivergenciaInventario::MANUAL,
        ]);

        return new DivergenciaInventarioResource($divergencia);
    }

    public function show(DivergenciaInventario $divergencia): DivergenciaInventarioResource
    {
        $this->empresaContext()->garantirModelRelacionadoDaEmpresa($divergencia, 'inventario');

        return new DivergenciaInventarioResource($divergencia);
    }

    public function update(
        UpdateDivergenciaInventarioRequest $request,
        DivergenciaInventario $divergencia
    ): DivergenciaInventarioResource {
        $this->empresaContext()->garantirModelRelacionadoDaEmpresa($divergencia, 'inventario');
        $divergencia->update($request->validated());

        return new DivergenciaInventarioResource($divergencia->fresh());
    }

    /** Registra o que foi feito a respeito e tira a divergencia das pendencias. */
    public function tratar(Request $request, DivergenciaInventario $divergencia): DivergenciaInventarioResource
    {
        $this->empresaContext()->garantirModelRelacionadoDaEmpresa($divergencia, 'inventario');

        $dados = $request->validate([
            'tratativa' => ['required', 'string', 'min:3', 'max:1000'],
        ], [
            'tratativa.required' => 'Informe o que foi feito para resolver a divergência.',
            'tratativa.min' => 'Informe o que foi feito para resolver a divergência.',
        ]);

        return $this->mudarSituacao($divergencia, 'DIVERGENCIA_TRATADA', [
            'situacao' => DivergenciaInventario::TRATADA,
            'tratativa' => trim($dados['tratativa']),
            'tratada_em' => now(),
            'tratada_por' => $request->user()?->id,
        ]);
    }

    public function reabrir(DivergenciaInventario $divergencia): DivergenciaInventarioResource
    {
        $this->empresaContext()->garantirModelRelacionadoDaEmpresa($divergencia, 'inventario');

        return $this->mudarSituacao($divergencia, 'DIVERGENCIA_REABERTA', [
            'situacao' => DivergenciaInventario::PENDENTE,
            'tratativa' => null,
            'tratada_em' => null,
            'tratada_por' => null,
        ]);
    }

    private function mudarSituacao(DivergenciaInventario $divergencia, string $operacao, array $dados): DivergenciaInventarioResource
    {
        $anteriores = $divergencia->only(['situacao', 'tratativa', 'tratada_em', 'tratada_por']);
        $divergencia->update($dados);

        app(LogOperacaoPatrimonialService::class)->registrar(
            $operacao,
            $divergencia,
            $divergencia->inventario->empresa_id,
            $anteriores,
            $divergencia->only(array_keys($dados)),
        );

        return new DivergenciaInventarioResource($divergencia->fresh());
    }

    public function destroy(DivergenciaInventario $divergencia): JsonResponse
    {
        $this->empresaContext()->garantirModelRelacionadoDaEmpresa($divergencia, 'inventario');
        $divergencia->delete();

        return response()->json(['message' => 'Divergência removida com sucesso.']);
    }
}
