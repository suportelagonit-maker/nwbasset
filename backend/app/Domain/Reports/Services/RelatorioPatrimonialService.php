<?php

namespace App\Domain\Reports\Services;

use App\Domain\Audit\Models\AuditoriaPatrimonial;
use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Depreciation\Models\DepreciacaoBem;
use App\Domain\Inventory\Models\DivergenciaInventario;
use App\Domain\Inventory\Models\Inventario;
use App\Domain\MultiCompany\Services\EmpresaContextService;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class RelatorioPatrimonialService
{
    public function __construct(
        private readonly EmpresaContextService $empresaContextService,
    ) {
    }

    public function relatorioBensPorLocal(?int $empresaId = null, ?int $filialId = null): Collection
    {
        $empresaId ??= $this->empresaContextService->getEmpresaAtual();
        $query = BemPatrimonial::query()
            ->selectRaw('local_id, count(*) as total_bens, sum(valor_aquisicao) as valor_total')
            ->with('local:id,nome,codigo')
            ->whereRaw("COALESCE(status_bem, '') <> 'baixado'")
            ->groupBy('local_id')
            ->orderBy('local_id');

        if ($empresaId !== null) {
            $query->where('empresa_id', $empresaId);
        }

        if ($filialId !== null) {
            $query->where('filial_id', $filialId);
        }

        return $query->get()->map(fn (BemPatrimonial $bem) => [
            'local_id' => $bem->local_id,
            'local' => $bem->local?->nome,
            'codigo_local' => $bem->local?->codigo,
            'total_bens' => (int) $bem->total_bens,
            'valor_total' => round((float) $bem->valor_total, 2),
        ]);
    }

    public function relatorioBensPorResponsavel(?int $empresaId = null, ?int $filialId = null): Collection
    {
        $empresaId ??= $this->empresaContextService->getEmpresaAtual();
        $query = BemPatrimonial::query()
            ->selectRaw('responsavel_id, count(*) as total_bens, sum(valor_aquisicao) as valor_total')
            ->with('responsavel:id,nome,matricula')
            ->whereRaw("COALESCE(status_bem, '') <> 'baixado'")
            ->groupBy('responsavel_id')
            ->orderBy('responsavel_id');

        if ($empresaId !== null) {
            $query->where('empresa_id', $empresaId);
        }

        if ($filialId !== null) {
            $query->where('filial_id', $filialId);
        }

        return $query->get()->map(fn (BemPatrimonial $bem) => [
            'responsavel_id' => $bem->responsavel_id,
            'responsavel' => $bem->responsavel?->nome,
            'matricula' => $bem->responsavel?->matricula,
            'total_bens' => (int) $bem->total_bens,
            'valor_total' => round((float) $bem->valor_total, 2),
        ]);
    }

    /** Um bem por linha, com a origem: o que foi comprado e o que veio de doacao. */
    public function relatorioOrigem(?int $empresaId = null, ?int $filialId = null): Collection
    {
        $empresaId ??= $this->empresaContextService->getEmpresaAtual();

        return BemPatrimonial::query()
            ->with(['local:id,nome', 'tipoProduto:id,nome'])
            ->whereRaw("COALESCE(status_bem, '') <> 'baixado'")
            ->when($empresaId !== null, fn ($q) => $q->where('empresa_id', $empresaId))
            ->when($filialId !== null, fn ($q) => $q->where('filial_id', $filialId))
            ->orderBy('numero_tombo')
            ->get()
            ->map(fn (BemPatrimonial $bem) => [
                'id' => $bem->id,
                'numero_tombo' => $bem->numero_tombo,
                'nome' => $bem->nome,
                'descricao' => $bem->descricao,
                'local' => $bem->local?->nome,
                'forma_aquisicao' => $bem->forma_aquisicao,
                'doador' => $bem->doador,
                'data_aquisicao' => $bem->data_aquisicao?->toDateString(),
                'valor' => round((float) $bem->valor_aquisicao, 2),
            ])
            ->toBase();
    }

    public function relatorioDepreciacao(?int $empresaId = null): Collection
    {
        $empresaId ??= $this->empresaContextService->getEmpresaAtual();

        // depreciacoes_bens tem uma linha por bem, base e MES, cada uma com o
        // acumulado ate aquele mes. A posicao do bem e a ultima competencia
        // apurada: somar todas as linhas multiplicaria o acumulado.
        $ultimasPorBem = DB::table('depreciacoes_bens')
            ->selectRaw('DISTINCT ON (bem_patrimonial_id) id')
            ->whereRaw("COALESCE(base_regra, 'fiscal') = 'fiscal'")
            ->orderBy('bem_patrimonial_id')
            ->orderByRaw('competencia DESC NULLS LAST')
            ->orderByDesc('data_calculo')
            ->orderByDesc('id');

        $query = DepreciacaoBem::query()
            ->with(['bemPatrimonial:id,numero_tombo,descricao,tipo_produto_id', 'bemPatrimonial.tipoProduto:id,nome', 'metodoDepreciacao:id,nome,codigo'])
            ->whereIn('id', $ultimasPorBem)
            ->whereHas('bemPatrimonial', fn ($q) => $q->whereRaw("COALESCE(status_bem, '') <> 'baixado'"))
            ->orderByDesc('data_calculo')
            ->orderByDesc('id');

        // Pela empresa do bem: o que veio de outra traz a ultima posicao de la.
        if ($empresaId !== null) {
            $query->whereHas('bemPatrimonial', fn ($q) => $q->where('empresa_id', $empresaId));
        }

        $calculados = $query->get()->map(fn (DepreciacaoBem $depreciacao) => [
            'id' => $depreciacao->id,
            'bem_patrimonial_id' => $depreciacao->bem_patrimonial_id,
            'numero_tombo' => $depreciacao->bemPatrimonial?->numero_tombo,
            'nome' => $depreciacao->bemPatrimonial?->nome,
            'descricao' => $depreciacao->bemPatrimonial?->descricao,
            'metodo' => $depreciacao->metodoDepreciacao?->nome,
            'taxa_anual' => (float) $depreciacao->taxa_anual,
            'valor_depreciado_acumulado' => (float) $depreciacao->valor_depreciado_acumulado,
            'valor_contabil' => (float) $depreciacao->valor_contabil,
            'data_calculo' => $depreciacao->data_calculo?->toDateString(),
            'competencia' => $depreciacao->competencia ? substr((string) $depreciacao->competencia, 0, 10) : null,
        ]);

        // Bem ainda sem apuracao (comprado neste mes) ou que nao deprecia
        // (terreno) vale o que custou. Fora da lista, o valor contabil total
        // do BI ficava menor que o real.
        $semCalculo = BemPatrimonial::query()
            ->whereRaw("COALESCE(status_bem, '') <> 'baixado'")
            ->when($empresaId !== null, fn ($q) => $q->where('empresa_id', $empresaId))
            ->with('tipoProduto:id,nome')
            ->whereNotIn('id', $calculados->pluck('bem_patrimonial_id')->all())
            ->orderBy('numero_tombo')
            ->get()
            ->map(fn (BemPatrimonial $bem) => [
                'id' => null,
                'bem_patrimonial_id' => $bem->id,
                'numero_tombo' => $bem->numero_tombo,
                'nome' => $bem->nome,
                'descricao' => $bem->descricao,
                'metodo' => null,
                'taxa_anual' => 0.0,
                'valor_depreciado_acumulado' => 0.0,
                'valor_contabil' => (float) $bem->valor_aquisicao,
                'data_calculo' => null,
                'competencia' => null,
            ]);

        return $calculados->toBase()->concat($semCalculo)->values();
    }

    public function relatorioInventario(?int $empresaId = null): Collection
    {
        $empresaId ??= $this->empresaContextService->getEmpresaAtual();
        $query = Inventario::query()
            ->withCount('itens')
            ->with(['conciliacao', 'empresa:id,nome_fantasia'])
            ->orderByDesc('data_inicio')
            ->orderByDesc('id');

        if ($empresaId !== null) {
            $query->where('empresa_id', $empresaId);
        }

        return $query->get()->map(fn (Inventario $inventario) => [
            'id' => $inventario->id,
            'empresa_id' => $inventario->empresa_id,
            'empresa' => $inventario->empresa?->nome_fantasia,
            'nome' => $inventario->nome,
            'status' => $inventario->status,
            'data_inicio' => $inventario->data_inicio?->toDateString(),
            'data_fim' => $inventario->data_fim?->toDateString(),
            'total_itens' => (int) $inventario->itens_count,
            'total_bens_encontrados' => (int) ($inventario->conciliacao?->total_bens_encontrados ?? 0),
            'divergencias' => (int) ($inventario->conciliacao?->divergencias ?? 0),
        ]);
    }

    public function relatorioDivergencias(?int $inventarioId = null, ?int $empresaId = null): Collection
    {
        $empresaId ??= $this->empresaContextService->getEmpresaAtual();
        $query = DivergenciaInventario::query()
            ->with([
                'inventario:id,empresa_id,nome',
                'bemPatrimonial:id,numero_tombo,descricao,tipo_produto_id',
                'bemPatrimonial.tipoProduto:id,nome',
            ])
            ->orderByDesc('id');

        if ($inventarioId !== null) {
            $query->where('inventario_id', $inventarioId);
        }

        if ($empresaId !== null) {
            $query->whereHas('inventario', fn ($q) => $q->where('empresa_id', $empresaId));
        }

        return $query->get()->map(fn (DivergenciaInventario $divergencia) => [
            'id' => $divergencia->id,
            'inventario_id' => $divergencia->inventario_id,
            'inventario' => $divergencia->inventario?->nome,
            'bem_patrimonial_id' => $divergencia->bem_patrimonial_id,
            'numero_tombo' => $divergencia->bemPatrimonial?->numero_tombo,
            'nome_bem' => $divergencia->bemPatrimonial?->nome,
            'descricao_bem' => $divergencia->bemPatrimonial?->descricao,
            'tipo_divergencia' => $divergencia->tipo_divergencia,
            'descricao' => $divergencia->descricao,
            'situacao' => $divergencia->situacao,
            'tratativa' => $divergencia->tratativa,
        ]);
    }
}
