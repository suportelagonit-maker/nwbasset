<?php

namespace App\Domain\MultiCompany\Services;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Support\Facades\DB;

/**
 * Impede apagar cadastro que ainda esta em uso.
 *
 * As chaves estrangeiras da estrutura (filial, unidade, departamento, local)
 * sao ON DELETE CASCADE: excluir um local levava junto, sem aviso, todos os
 * bens que estavam nele, com a depreciacao e o historico de cada um.
 */
class VinculosService
{
    /** tabela do cadastro => [rotulo => [[tabela, coluna], ...]] */
    private const VINCULOS = [
        'locais' => [
            'bens' => [['bens_patrimoniais', 'local_id']],
            'transferências' => [['transferencias_bens', 'origem_local_id'], ['transferencias_bens', 'destino_local_id']],
            'registros no histórico de localização' => [['historico_localizacao_bens', 'local_id']],
            'inventários' => [['inventario_locais', 'local_id']],
        ],
        'departamentos' => [
            'bens' => [['bens_patrimoniais', 'departamento_id']],
            'locais' => [['locais', 'departamento_id']],
            'responsáveis' => [['responsaveis', 'departamento_id']],
            'transferências' => [['transferencias_bens', 'origem_departamento_id'], ['transferencias_bens', 'destino_departamento_id']],
            'registros no histórico de localização' => [['historico_localizacao_bens', 'departamento_id']],
        ],
        'unidades_administrativas' => [
            'bens' => [['bens_patrimoniais', 'unidade_administrativa_id']],
            'departamentos' => [['departamentos', 'unidade_administrativa_id']],
            'locais' => [['locais', 'unidade_administrativa_id']],
            'transferências' => [['transferencias_bens', 'origem_unidade_administrativa_id'], ['transferencias_bens', 'destino_unidade_administrativa_id']],
            'registros no histórico de localização' => [['historico_localizacao_bens', 'unidade_administrativa_id']],
        ],
        'filiais' => [
            'bens' => [['bens_patrimoniais', 'filial_id']],
            'inventários' => [['inventarios', 'filial_id']],
            'unidades administrativas' => [['unidades_administrativas', 'filial_id']],
            'departamentos' => [['departamentos', 'filial_id']],
            'locais' => [['locais', 'filial_id']],
            'responsáveis' => [['responsaveis', 'filial_id']],
            'transferências' => [['transferencias_bens', 'filial_id'], ['transferencias_bens', 'destino_filial_id']],
            'baixas' => [['baixas_bens', 'filial_id']],
            'etiquetas' => [['plaquetas_patrimoniais', 'filial_id']],
        ],
        'empresas' => [
            'bens' => [['bens_patrimoniais', 'empresa_id']],
            'inventários' => [['inventarios', 'empresa_id']],
            'etiquetas' => [['plaquetas_patrimoniais', 'empresa_id']],
            'locais' => [['locais', 'empresa_id']],
            'responsáveis' => [['responsaveis', 'empresa_id']],
            'transferências' => [['transferencias_bens', 'empresa_id'], ['transferencias_bens', 'destino_empresa_id']],
        ],
        'responsaveis' => [
            'bens' => [['bens_patrimoniais', 'responsavel_id']],
            'registros de responsabilidade' => [['responsabilidade_bens', 'responsavel_id']],
            'termos de entrega' => [['termos_entrega', 'responsavel_id']],
            'transferências' => [['transferencias_bens', 'origem_responsavel_id'], ['transferencias_bens', 'destino_responsavel_id']],
        ],
        'metodos_depreciacao' => [
            'cálculos de depreciação' => [['depreciacoes_bens', 'metodo_depreciacao_id']],
            'regras de depreciação' => [['regras_depreciacao_tipos_bens', 'metodo_depreciacao_id']],
            'parâmetros de depreciação' => [['parametros_depreciacao', 'metodo_depreciacao_id'], ['parametros_depreciacao_bens', 'metodo_depreciacao_id']],
        ],
        'tipos_produtos' => [
            'bens' => [['bens_patrimoniais', 'tipo_produto_id']],
            'regras de depreciação' => [['regras_depreciacao_tipos_bens', 'tipo_produto_id']],
        ],
    ];

    public function garantirSemVinculos(Model $cadastro): void
    {
        $encontrados = [];

        foreach (self::VINCULOS[$cadastro->getTable()] ?? [] as $rotulo => $referencias) {
            $tabelas = [];

            foreach ($referencias as [$tabela, $coluna]) {
                $tabelas[$tabela][] = $coluna;
            }

            $total = 0;

            foreach ($tabelas as $tabela => $colunas) {
                $total += DB::table($tabela)
                    ->where(function ($consulta) use ($colunas, $cadastro): void {
                        foreach ($colunas as $coluna) {
                            $consulta->orWhere($coluna, $cadastro->getKey());
                        }
                    })
                    ->count();
            }

            if ($total > 0) {
                $encontrados[] = $rotulo.' ('.$total.')';
            }
        }

        if ($encontrados !== []) {
            throw new HttpResponseException(response()->json([
                'message' => 'Não é possível excluir: este cadastro ainda está em uso. Vínculos: '.implode(', ', $encontrados).'. Mova ou exclua esses registros antes, ou mude a situação do cadastro para inativo.',
            ], 409));
        }
    }
}
