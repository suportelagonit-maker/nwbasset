<?php

namespace App\Domain\Dashboard\Queries;

use Illuminate\Support\Facades\DB;
use stdClass;

class DashboardResumoQuery
{
    public function run(?array $empresaIds = null, ?int $filialId = null): stdClass
    {
        $inicioMesAtual = now()->startOfMonth()->toDateString();
        $inicioMesAnterior = now()->subMonthNoOverflow()->startOfMonth()->toDateString();

        $query = DB::table('bens_patrimoniais as bp')
            // Bem baixado saiu do patrimonio: nao conta nem soma.
            ->whereRaw("COALESCE(bp.status_bem, '') <> 'baixado'")
            ->selectRaw('COUNT(*)::int as total_bens')
            ->selectRaw('COALESCE(SUM(bp.valor_aquisicao), 0)::numeric(15,2) as valor_total_patrimonio')
            // Doacao recebida soma no patrimonio, mas nao foi gasto.
            ->selectRaw("COUNT(*) FILTER (WHERE bp.forma_aquisicao = 'DOACAO_RECEBIDA')::int as bens_doados")
            ->selectRaw("COALESCE(SUM(bp.valor_aquisicao) FILTER (WHERE bp.forma_aquisicao = 'DOACAO_RECEBIDA'), 0)::numeric(15,2) as valor_doado")
            ->selectRaw("COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM depreciacoes_bens db WHERE db.bem_patrimonial_id = bp.id))::int as bens_depreciados")
            ->selectRaw("COUNT(*) FILTER (WHERE COALESCE(NULLIF(TRIM(bp.numero_tombo), ''), '') = '')::int as bens_sem_plaqueta")
            // "Em dia" = apurado ate o mes anterior (o ultimo que ja pode ser
            // apurado). Conta tambem quem ainda nao tem mes a apurar (entrou em
            // uso neste mes) e quem ja chegou ao valor residual (fim da vida util).
            ->selectRaw(
                "COUNT(*) FILTER (WHERE
                    COALESCE(bp.data_inicio_uso, bp.data_aquisicao) >= ?
                    OR EXISTS (
                        SELECT 1 FROM depreciacoes_bens db
                        WHERE db.bem_patrimonial_id = bp.id
                          AND (db.competencia >= ? OR db.valor_contabil <= db.valor_residual)
                    )
                )::int as bens_depreciacao_em_dia",
                [$inicioMesAtual, $inicioMesAnterior],
            );

        if (! empty($empresaIds)) {
            $query->whereIn('bp.empresa_id', $empresaIds);
        }

        if ($filialId !== null) {
            $query->where('bp.filial_id', $filialId);
        }

        $resumo = $query->first();

        $inventariosAbertos = DB::table('inventarios')
            ->when(! empty($empresaIds), fn ($q) => $q->whereIn('empresa_id', $empresaIds))
            ->when($filialId !== null, fn ($q) => $q->where('filial_id', $filialId))
            ->whereIn('status', ['ABERTO', 'EM_ANDAMENTO'])
            ->count();

        $ultimaCompetencia = DB::table('depreciacoes_bens as db')
            ->join('bens_patrimoniais as bp', 'bp.id', '=', 'db.bem_patrimonial_id')
            ->when(! empty($empresaIds), fn ($q) => $q->whereIn('bp.empresa_id', $empresaIds))
            ->when($filialId !== null, fn ($q) => $q->where('bp.filial_id', $filialId))
            ->max('db.competencia');

        // Cobertura dos inventarios em andamento: itens encontrados / itens a contar.
        $coberturaInventarios = DB::table('inventario_itens as ii')
            ->join('inventarios as i', 'i.id', '=', 'ii.inventario_id')
            ->when(! empty($empresaIds), fn ($q) => $q->whereIn('i.empresa_id', $empresaIds))
            ->when($filialId !== null, fn ($q) => $q->where('i.filial_id', $filialId))
            ->whereIn('i.status', ['ABERTO', 'EM_ANDAMENTO'])
            ->selectRaw('COUNT(*)::int as itens_total')
            ->selectRaw('COUNT(*) FILTER (WHERE ii.localizado IS TRUE)::int as itens_encontrados')
            ->first();

        $divergenciasAbertas = DB::table('divergencias_inventario as di')
            ->join('inventarios as i', 'i.id', '=', 'di.inventario_id')
            ->when(! empty($empresaIds), fn ($q) => $q->whereIn('i.empresa_id', $empresaIds))
            ->when($filialId !== null, fn ($q) => $q->where('i.filial_id', $filialId))
            // Pendente e a que ninguem tratou, mesmo com o inventario ja
            // finalizado: e na finalizacao que elas nascem.
            ->where('di.situacao', 'PENDENTE')
            ->count();

        $totalEmpresas = DB::table('empresas')
            ->when(! empty($empresaIds), fn ($q) => $q->whereIn('id', $empresaIds))
            ->count();

        $totalUnidades = DB::table('unidades_administrativas')
            ->when(! empty($empresaIds), fn ($q) => $q->whereIn('empresa_id', $empresaIds))
            ->when($filialId !== null, fn ($q) => $q->where('filial_id', $filialId))
            ->count();

        $totalDepartamentos = DB::table('departamentos')
            ->when(! empty($empresaIds), fn ($q) => $q->whereIn('empresa_id', $empresaIds))
            ->when($filialId !== null, fn ($q) => $q->where('filial_id', $filialId))
            ->count();

        $totalLocais = DB::table('locais')
            ->when(! empty($empresaIds), fn ($q) => $q->whereIn('empresa_id', $empresaIds))
            ->when($filialId !== null, fn ($q) => $q->where('filial_id', $filialId))
            ->count();

        $totalUsuarios = DB::table('usuarios_empresas')
            ->when(! empty($empresaIds), fn ($q) => $q->whereIn('empresa_id', $empresaIds))
            ->distinct('usuario_id')
            ->count('usuario_id');

        return (object) [
            'total_bens' => (int) ($resumo->total_bens ?? 0),
            'valor_total_patrimonio' => round((float) ($resumo->valor_total_patrimonio ?? 0), 2),
            'bens_doados' => (int) ($resumo->bens_doados ?? 0),
            'valor_doado' => round((float) ($resumo->valor_doado ?? 0), 2),
            'bens_depreciados' => (int) ($resumo->bens_depreciados ?? 0),
            'bens_sem_plaqueta' => (int) ($resumo->bens_sem_plaqueta ?? 0),
            'bens_depreciacao_em_dia' => (int) ($resumo->bens_depreciacao_em_dia ?? 0),
            'ultima_competencia_depreciacao' => $ultimaCompetencia ? substr((string) $ultimaCompetencia, 0, 10) : null,
            'inventarios_abertos' => (int) $inventariosAbertos,
            'inventario_itens_total' => (int) ($coberturaInventarios->itens_total ?? 0),
            'inventario_itens_encontrados' => (int) ($coberturaInventarios->itens_encontrados ?? 0),
            'divergencias_abertas' => (int) $divergenciasAbertas,
            'total_empresas' => (int) $totalEmpresas,
            'total_unidades' => (int) $totalUnidades,
            'total_departamentos' => (int) $totalDepartamentos,
            'total_locais' => (int) $totalLocais,
            'total_usuarios' => (int) $totalUsuarios,
        ];
    }
}
