<?php

use App\Domain\AssetMovements\Controllers\BaixaBemController;
use App\Domain\AssetMovements\Controllers\HistoricoLocalizacaoBemController;
use App\Domain\AssetMovements\Controllers\ResponsabilidadeBemController;
use App\Domain\AssetMovements\Controllers\AssinaturaTermoController;
use App\Domain\AssetMovements\Controllers\TermoEntregaController;
use App\Domain\AssetMovements\Controllers\TransferenciaBemController;
use App\Domain\AssetRegistry\Controllers\BemPatrimonialController;
use App\Domain\AssetRegistry\Controllers\DuplicarBemController;
use App\Domain\AssetRegistry\Controllers\BemPatrimonialDocumentoController;
use App\Domain\AssetRegistry\Controllers\BemPatrimonialImagemController;
use App\Domain\AssetRegistry\Controllers\PlaquetaPatrimonialController;
use App\Domain\AssetRegistry\Controllers\TipoProdutoController;
use App\Domain\AssetRegistry\Controllers\PublicPlaquetaLookupController;
use App\Domain\Audit\Controllers\AuditoriaPatrimonialController;
use App\Domain\Auth\Controllers\AuthController;
use App\Domain\Auth\Controllers\RolePermissaoController;
use App\Domain\Auth\Controllers\TermoUsoController;
use App\Domain\Auth\Controllers\LiberadoNwbIdController;
use App\Domain\Auth\Controllers\UsuarioController;
use App\Domain\Auth\Controllers\VerComoController;
use App\Domain\Dashboard\Controllers\DashboardPatrimonialController;
use App\Domain\Depreciation\Controllers\DepreciacaoBemController;
use App\Domain\Depreciation\Controllers\MetodoDepreciacaoController;
use App\Domain\Depreciation\Controllers\ParametroDepreciacaoController;
use App\Domain\Depreciation\Controllers\RegraDepreciacaoTipoBemController;
use App\Domain\Depreciation\Controllers\TipoBemPatrimonialController;
use App\Domain\Inventory\Controllers\ConciliacaoPatrimonialController;
use App\Domain\Inventory\Controllers\DivergenciaInventarioController;
use App\Domain\Inventory\Controllers\InventarioController;
use App\Domain\Inventory\Controllers\InventarioItemController;
use App\Domain\Organization\Controllers\EmpresaController;
use App\Domain\Organization\Controllers\FilialController;
use App\Domain\Organization\Controllers\DepartamentoController;
use App\Domain\Organization\Controllers\LocalController;
use App\Domain\Organization\Controllers\ResponsavelController;
use App\Domain\Organization\Controllers\ResponsavelNwbSystemController;
use App\Domain\Organization\Controllers\UnidadeAdministrativaController;
use App\Domain\Reports\Controllers\ExportacaoRelatoriosController;
use App\Domain\Reports\Controllers\RelatorioPatrimonialController;
use App\Domain\Audit\Controllers\TrilhaAuditoriaController;
use App\Domain\Depreciation\Controllers\CiapController;
use App\Domain\Depreciation\Controllers\DepreciacaoOperacaoController;
use App\Domain\Depreciation\Controllers\EventoValorBemController;
use App\Domain\Inventory\Controllers\ContagemInventarioController;
use App\Domain\Notifications\Controllers\PushController;
use Illuminate\Support\Facades\Route;

Route::get('/v1/status', function () {
    return response()->json([
        'app' => 'NWB Asset',
        'status' => 'ok',
    ]);
});

Route::prefix('v1')->group(function (): void {
    Route::get('public/plaquetas/lookup', [PublicPlaquetaLookupController::class, 'show'])->middleware('throttle:consulta-publica');
    Route::middleware('throttle:assinatura-termo')->prefix('public/termos/{codigo}')->where(['codigo' => '[A-Za-z0-9]{48}'])->group(function (): void {
        Route::get('/', [AssinaturaTermoController::class, 'show']);
        Route::post('abrir', [AssinaturaTermoController::class, 'abrir']);
        Route::post('assinar', [AssinaturaTermoController::class, 'assinar']);
    });
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:login');
    Route::get('auth/nwbid/config', [AuthController::class, 'nwbidConfig']);
    Route::post('auth/nwbid', [AuthController::class, 'loginNwbId'])->middleware('throttle:login');

    Route::middleware('auth:sanctum')->group(function (): void {
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::post('auth/logout', [AuthController::class, 'logout']);
        // "Ver como": testar o sistema com as permissoes de outro perfil.
        Route::get('auth/ver-como', [VerComoController::class, 'show']);
        Route::post('auth/ver-como', [VerComoController::class, 'entrar']);
        Route::delete('auth/ver-como', [VerComoController::class, 'sair']);
        // Avisos push do proprio usuario (nao dependem de empresa ativa).
        Route::get('push', [PushController::class, 'show']);
        Route::post('push/assinaturas', [PushController::class, 'assinar']);
        Route::delete('push/assinaturas', [PushController::class, 'desassinar']);
        Route::put('push/preferencias', [PushController::class, 'preferencias']);
        Route::post('push/teste', [PushController::class, 'teste'])->middleware('throttle:6,1');
        Route::get('termo-uso', [TermoUsoController::class, 'show']);
        Route::post('termo-uso/aceite', [TermoUsoController::class, 'aceitar']);
        Route::apiResource('empresas', EmpresaController::class)
            ->parameters(['empresas' => 'empresa']);
        Route::post('empresas/{empresa}/logo', [EmpresaController::class, 'uploadLogo']);
        Route::delete('empresas/{empresa}/logo', [EmpresaController::class, 'destroyLogo']);

        Route::middleware(['empresa.context', 'role.permission:usuarios'])->group(function (): void {
            Route::get('usuarios/catalogo-permissoes', [UsuarioController::class, 'catalogoPermissoes']);
            // Antes do resource: "liberados" nao e o id de um usuario.
            Route::get('usuarios/liberados', [LiberadoNwbIdController::class, 'index']);
            Route::post('usuarios/liberados', [LiberadoNwbIdController::class, 'store']);
            Route::apiResource('usuarios', UsuarioController::class)
                ->parameters(['usuarios' => 'usuario']);
        });

        Route::middleware(['empresa.context', 'role.permission:filiais'])->group(function (): void {
            Route::apiResource('filiais', FilialController::class)
                ->parameters(['filiais' => 'filial']);
        });

        Route::middleware(['empresa.context', 'role.permission:permissoes'])->group(function (): void {
            Route::get('roles-permissoes', [RolePermissaoController::class, 'index']);
        });

        Route::middleware(['empresa.context', 'role.permission:bens'])->group(function (): void {
            // Antes do resource: "por-etiqueta" nao e o id de um bem.
            Route::get('bens/por-etiqueta', [BemPatrimonialController::class, 'porEtiqueta']);
            Route::apiResource('bens', BemPatrimonialController::class)
                ->parameters(['bens' => 'bem']);
            Route::post('bens/{bem}/duplicar', DuplicarBemController::class);
            Route::post('bens/{bem}/imagens', [BemPatrimonialImagemController::class, 'store']);
            Route::put('bens/{bem}/imagens/ordenacao', [BemPatrimonialImagemController::class, 'reordenar']);
            Route::patch('bens/{bem}/imagens/{imagem}/principal', [BemPatrimonialImagemController::class, 'definirPrincipal']);
            Route::delete('bens/{bem}/imagens/{imagem}', [BemPatrimonialImagemController::class, 'destroy']);
            Route::post('bens/{bem}/documentos', [BemPatrimonialDocumentoController::class, 'store']);
            Route::patch('bens/{bem}/documentos/{documento}', [BemPatrimonialDocumentoController::class, 'update']);
            Route::delete('bens/{bem}/documentos/{documento}', [BemPatrimonialDocumentoController::class, 'destroy']);
            Route::apiResource('plaquetas', PlaquetaPatrimonialController::class)
                ->parameters(['plaquetas' => 'plaqueta']);
            Route::post('plaquetas/estoque', [PlaquetaPatrimonialController::class, 'storeEstoque']);
            Route::post('plaquetas/importar', [PlaquetaPatrimonialController::class, 'importar']);
            Route::post('plaquetas/vincular', [PlaquetaPatrimonialController::class, 'vincular']);
            Route::apiResource('unidades-administrativas', UnidadeAdministrativaController::class)
                ->parameters(['unidades-administrativas' => 'unidade_administrativa']);
            Route::apiResource('departamentos', DepartamentoController::class);
            Route::apiResource('locais', LocalController::class)
                ->parameters(['locais' => 'local']);
            Route::post('responsaveis/nwb-system/busca', [ResponsavelNwbSystemController::class, 'buscar'])->middleware('throttle:120,1');
            Route::post('responsaveis/nwb-system', [ResponsavelNwbSystemController::class, 'store'])->middleware('throttle:30,1,cpf-nwb-system');
            Route::post('responsaveis/{responsavel}/nwb-system', [ResponsavelNwbSystemController::class, 'completar'])->middleware(['role.permission:bens,atualizar', 'throttle:30,1,cpf-nwb-system']);
            Route::apiResource('responsaveis', ResponsavelController::class)
                ->parameters(['responsaveis' => 'responsavel']);
            Route::apiResource('tipos-produtos', TipoProdutoController::class)
                ->parameters(['tipos-produtos' => 'tipos_produto']);
        });

        Route::middleware(['empresa.context', 'role.permission:movimentacoes'])->group(function (): void {
            Route::get('termos-entrega/opcoes', [TermoEntregaController::class, 'opcoes']);
            Route::get('termos-entrega/modelo', [TermoEntregaController::class, 'modelo']);
            Route::put('termos-entrega/modelo', [TermoEntregaController::class, 'salvarModelo']);
            Route::get('termos-entrega/{termo}/arquivos/{arquivo}', [TermoEntregaController::class, 'arquivo'])->whereNumber('arquivo');
            Route::get('termos-entrega', [TermoEntregaController::class, 'index']);
            Route::post('termos-entrega', [TermoEntregaController::class, 'store']);
            Route::post('termos-entrega/{termo}/assinado', [TermoEntregaController::class, 'anexar']);
            Route::post('termos-entrega/{termo}/link', [TermoEntregaController::class, 'link']);
            Route::post('termos-entrega/{termo}/devolucao', [TermoEntregaController::class, 'devolver']);
            Route::post('termos-entrega/{termo}/cancelar', [TermoEntregaController::class, 'cancelar']);
            Route::get('termos-entrega/{termo}', [TermoEntregaController::class, 'show'])->whereNumber('termo');
            Route::apiResource('historico-localizacao-bens', HistoricoLocalizacaoBemController::class)
                ->parameters(['historico-localizacao-bens' => 'historico_localizacao_bem']);
            Route::get('transferencias-bens/opcoes', [TransferenciaBemController::class, 'opcoes']);
            Route::post('transferencias-bens/mover', [TransferenciaBemController::class, 'mover']);
            Route::apiResource('transferencias-bens', TransferenciaBemController::class)
                ->parameters(['transferencias-bens' => 'transferencia_bem']);
            Route::apiResource('baixas-bens', BaixaBemController::class)
                ->parameters(['baixas-bens' => 'baixa_bem']);
            Route::apiResource('responsabilidade-bens', ResponsabilidadeBemController::class)
                ->parameters(['responsabilidade-bens' => 'responsabilidade_bem']);
        });

        Route::middleware(['empresa.context', 'role.permission:depreciacoes'])->group(function (): void {
            Route::apiResource('tipos-bens-patrimoniais', TipoBemPatrimonialController::class)
                ->parameters(['tipos-bens-patrimoniais' => 'tipo_bem'])
                ->only(['index', 'store', 'update', 'destroy']);
            // Operacoes da depreciacao: apuracao mensal, fechamento de
            // competencia e memoria de calculo do bem.
            Route::post('depreciacao/processar', [DepreciacaoOperacaoController::class, 'processar']);
            Route::post('depreciacao/fechar', [DepreciacaoOperacaoController::class, 'fechar']);
            Route::post('depreciacao/reabrir', [DepreciacaoOperacaoController::class, 'reabrir']);
            Route::get('depreciacao/fechamentos', [DepreciacaoOperacaoController::class, 'fechamentos']);
            Route::post('depreciacao/tabela-padrao', [DepreciacaoOperacaoController::class, 'tabelaPadrao']);
            Route::get('bens/{bem}/cronograma-depreciacao', [DepreciacaoOperacaoController::class, 'cronograma']);
            // Eventos de valor do bem (acrescimo, reavaliacao, impairment, baixa parcial).
            Route::get('bens/{bem}/eventos-valor', [EventoValorBemController::class, 'index']);
            Route::post('bens/{bem}/eventos-valor', [EventoValorBemController::class, 'store']);
            Route::delete('bens/{bem}/eventos-valor/{evento}', [EventoValorBemController::class, 'destroy']);
            // CIAP: credito de ICMS do ativo em 48 meses (Bloco G).
            Route::get('bens/{bem}/ciap', [CiapController::class, 'doBem']);
            Route::put('bens/{bem}/ciap', [CiapController::class, 'definirCredito']);
            Route::get('ciap/apuracao', [CiapController::class, 'apuracao']);
            Route::put('ciap/fatores', [CiapController::class, 'definirFator']);
            Route::get('ciap/bloco-g', [CiapController::class, 'blocoG']);
            Route::apiResource('regras-depreciacao', RegraDepreciacaoTipoBemController::class)
                ->parameters(['regras-depreciacao' => 'regra_depreciacao']);
            Route::apiResource('parametros-depreciacao', ParametroDepreciacaoController::class)
                ->parameters(['parametros-depreciacao' => 'parametro_depreciacao']);
            Route::apiResource('depreciacoes', DepreciacaoBemController::class)
                ->parameters(['depreciacoes' => 'depreciacao']);
        });

        Route::middleware(['role.permission:depreciacoes'])->group(function (): void {
            Route::apiResource('metodos-depreciacao', MetodoDepreciacaoController::class)
                ->parameters(['metodos-depreciacao' => 'metodo_depreciacao']);
        });

        // Contar, finalizar e tratar divergencia e mexer num inventario que ja
        // existe. Por serem POST, exigiam a permissao de CRIAR inventario, e o
        // operador de inventario nao conseguia registrar nenhuma leitura.
        Route::middleware(['empresa.context', 'role.permission:inventarios,atualizar'])->group(function (): void {
            Route::post('inventarios/{inventario}/leituras', [ContagemInventarioController::class, 'registrarLeituras']);
            Route::post('inventarios/{inventario}/finalizar', [ContagemInventarioController::class, 'finalizar']);
            Route::post('divergencias/{divergencia}/tratar', [DivergenciaInventarioController::class, 'tratar']);
            Route::post('divergencias/{divergencia}/reabrir', [DivergenciaInventarioController::class, 'reabrir']);
        });

        Route::middleware(['empresa.context', 'role.permission:inventarios'])->group(function (): void {
            // Contagem em campo: leitura de etiqueta, fila offline e
            // conciliacao ao final.
            Route::get('inventarios/{inventario}/contagem', [ContagemInventarioController::class, 'show']);
            Route::apiResource('inventarios', InventarioController::class)
                ->parameters(['inventarios' => 'inventario']);
            Route::apiResource('inventario-itens', InventarioItemController::class)
                ->parameters(['inventario-itens' => 'inventario_item']);
            Route::apiResource('conciliacoes', ConciliacaoPatrimonialController::class)
                ->parameters(['conciliacoes' => 'conciliacao']);
            Route::apiResource('divergencias', DivergenciaInventarioController::class)
                ->parameters(['divergencias' => 'divergencia']);
        });

        Route::middleware(['empresa.context', 'role.permission:auditoria'])->group(function (): void {
            Route::get('trilha-auditoria', [TrilhaAuditoriaController::class, 'index']);
        });

        Route::middleware(['empresa.context', 'role.permission:relatorios'])->group(function (): void {
            Route::apiResource('auditorias', AuditoriaPatrimonialController::class)
                ->parameters(['auditorias' => 'auditoria']);

            Route::prefix('relatorios')->group(function (): void {
                Route::get('bens-por-local', [RelatorioPatrimonialController::class, 'bensPorLocal']);
                Route::get('bens-por-responsavel', [RelatorioPatrimonialController::class, 'bensPorResponsavel']);
                Route::get('origem', [RelatorioPatrimonialController::class, 'origem']);
                Route::get('depreciacao', [RelatorioPatrimonialController::class, 'depreciacao']);
                Route::get('inventario', [RelatorioPatrimonialController::class, 'inventario']);
                Route::get('divergencias', [RelatorioPatrimonialController::class, 'divergencias']);
            });

            Route::prefix('exportacoes')->group(function (): void {
                Route::get('bens-por-local/pdf', [ExportacaoRelatoriosController::class, 'bensPorLocalPdf']);
                Route::get('bens-por-local/excel', [ExportacaoRelatoriosController::class, 'bensPorLocalExcel']);
                Route::get('bens-por-local/csv', [ExportacaoRelatoriosController::class, 'bensPorLocalCsv']);
                Route::get('bens-por-responsavel/pdf', [ExportacaoRelatoriosController::class, 'bensPorResponsavelPdf']);
                Route::get('depreciacao/pdf', [ExportacaoRelatoriosController::class, 'depreciacaoPdf']);
                Route::get('inventario/pdf', [ExportacaoRelatoriosController::class, 'inventarioPdf']);
                Route::get('divergencias/pdf', [ExportacaoRelatoriosController::class, 'divergenciasPdf']);
            });
        });

        Route::middleware(['role.permission:dashboard'])->group(function (): void {
            Route::prefix('dashboard/patrimonio')->group(function (): void {
                Route::get('overview', [DashboardPatrimonialController::class, 'overview']);
                Route::get('resumo', [DashboardPatrimonialController::class, 'resumo']);
                Route::get('bens-por-local', [DashboardPatrimonialController::class, 'bensPorLocal']);
                Route::get('bens-por-departamento', [DashboardPatrimonialController::class, 'bensPorDepartamento']);
                Route::get('evolucao-patrimonio', [DashboardPatrimonialController::class, 'evolucaoPatrimonio']);
            });
        });
    });
});
