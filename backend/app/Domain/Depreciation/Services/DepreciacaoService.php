<?php

namespace App\Domain\Depreciation\Services;

use App\Domain\Audit\Services\LogOperacaoPatrimonialService;
use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Depreciation\Models\DepreciacaoBem;
use App\Domain\Depreciation\Models\MetodoDepreciacao;
use App\Domain\Depreciation\Models\ParametroDepreciacao;
use App\Domain\Depreciation\Models\RegraDepreciacaoTipoBem;
use App\Domain\Depreciation\Support\ParcelaDepreciacao;
use App\Domain\Depreciation\Models\TipoBemPatrimonial;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class DepreciacaoService
{
    /**
     * Tipo criado pela empresa nasce com a taxa de equipamentos em geral da
     * Receita (10% a.a.). Sem isto o bem ficava sem depreciar e sem aviso.
     */
    private const VIDA_UTIL_TIPO_NOVO = 10;

    /** Marca a regra criada sozinha para um tipo da empresa, ainda por conferir. */
    public const OBSERVACAO_TIPO_NOVO = 'Criada automaticamente com a taxa de equipamentos em geral (10% ao ano). Confirme com a contabilidade.';

    private const PRESETS_TIPO_BEM = [
        'informatica' => [
            'nome' => 'Informática',
            'vida_util_anos' => 5,
            'valor_residual_percentual' => 0.0,
        ],
        'equipamentos' => [
            'nome' => 'Equipamentos',
            'vida_util_anos' => 10,
            'valor_residual_percentual' => 0.0,
        ],
        'mobiliario' => [
            'nome' => 'Mobiliário',
            'vida_util_anos' => 10,
            'valor_residual_percentual' => 0.0,
        ],
        'veiculos' => [
            'nome' => 'Veículos',
            'vida_util_anos' => 5,
            'valor_residual_percentual' => 0.0,
        ],
        'imoveis' => [
            'nome' => 'Imóveis',
            'vida_util_anos' => 25,
            'valor_residual_percentual' => 0.0,
        ],
        'utensilios' => [
            'nome' => 'Utensílios',
            'vida_util_anos' => 10,
            'valor_residual_percentual' => 0.0,
        ],
        'terrenos' => [
            'nome' => 'Terrenos',
            'vida_util_anos' => 1,
            'valor_residual_percentual' => 0.0,
            'depreciavel' => false,
        ],
        'edificacoes' => [
            'nome' => 'Edificações',
            'vida_util_anos' => 25,
            'valor_residual_percentual' => 0.0,
            'depreciavel' => true,
        ],
    ];

    public function __construct(
        private readonly RegraDepreciacaoEfetivaResolverService $regraEfetivaResolverService,
        private readonly CronogramaDepreciacaoService $cronogramaService,
        private readonly RazaoDepreciacaoService $razaoService,
    ) {
    }

    /**
     * Calcula a depreciacao da empresa ate a competencia informada.
     *
     * Antes isto gravava uma fotografia anual por bem; agora delega para a
     * razao mensal, que preenche mes a mes tudo que ainda falta. O retorno
     * mantem as chaves antigas para nao quebrar quem ja consome.
     *
     * @return array<string, mixed>
     */
    public function aplicarDepreciacaoAutomaticaPorEmpresa(
        int $empresaId,
        ?int $metodoDepreciacaoId = null,
        ?string $dataCalculo = null,
        string $baseRegra = 'fiscal'
    ): array {
        $resultado = $this->razaoService->processarAte(
            $empresaId,
            $dataCalculo ?? now()->toDateString(),
            $baseRegra,
        );

        return $resultado + [
            'metodo_depreciacao_id' => $metodoDepreciacaoId,
            'data_calculo' => $resultado['ate'],
            'bens_processados' => $resultado['lancamentos'],
            'depreciacoes_criadas' => $resultado['lancamentos'],
            'depreciacoes_atualizadas' => 0,
        ];
    }

    public function calcularDepreciacaoAnual(float $valorAquisicao, float $valorResidual, int $vidaUtilAnos): float
    {
        $this->validarVidaUtil($vidaUtilAnos);

        $valorDepreciavel = max(0, $valorAquisicao - $valorResidual);

        return round($valorDepreciavel / $vidaUtilAnos, 2);
    }

    public function calcularValorContabil(float $valorAquisicao, float $valorDepreciadoAcumulado): float
    {
        return round(max(0, $valorAquisicao - $valorDepreciadoAcumulado), 2);
    }

    public function registrarDepreciacao(array $data): DepreciacaoBem
    {
        return DB::transaction(function () use ($data): DepreciacaoBem {
            $bem = BemPatrimonial::query()->findOrFail($data['bem_patrimonial_id']);
            $metodo = $this->resolverMetodoDepreciacao($data['metodo_depreciacao_id'] ?? null, $bem);

            $payload = $this->montarPayloadDepreciacao($bem, $metodo, $data);

            $existe = DepreciacaoBem::query()
                ->where('bem_patrimonial_id', $payload['bem_patrimonial_id'])
                ->where('base_regra', $payload['base_regra'])
                ->whereDate('competencia', $payload['competencia'])
                ->exists();

            if ($existe) {
                throw ValidationException::withMessages([
                    'data_calculo' => 'Ja existe depreciacao registrada para este bem na competencia informada.',
                ]);
            }

            $depreciacao = DepreciacaoBem::query()->create($payload);

            app(LogOperacaoPatrimonialService::class)->registrar(
                'DEPRECIACAO_BEM',
                $depreciacao,
                $depreciacao->empresa_id,
                [],
                $depreciacao->toArray(),
            );

            return $depreciacao;
        });
    }

    public function atualizarDepreciacao(DepreciacaoBem $depreciacao, array $data): DepreciacaoBem
    {
        return DB::transaction(function () use ($depreciacao, $data): DepreciacaoBem {
            $bem = BemPatrimonial::query()->findOrFail($data['bem_patrimonial_id'] ?? $depreciacao->bem_patrimonial_id);
            $metodo = $this->resolverMetodoDepreciacao(
                $data['metodo_depreciacao_id'] ?? $depreciacao->metodo_depreciacao_id,
                $bem,
            );

            $payload = $this->montarPayloadDepreciacao($bem, $metodo, [
                'empresa_id' => $data['empresa_id'] ?? $depreciacao->empresa_id,
                'valor_aquisicao' => $data['valor_aquisicao'] ?? $depreciacao->valor_aquisicao,
                'valor_residual' => $data['valor_residual'] ?? $depreciacao->valor_residual,
                'vida_util_anos' => $data['vida_util_anos'] ?? $depreciacao->vida_util_anos,
                'data_calculo' => $data['data_calculo'] ?? $depreciacao->data_calculo?->toDateString(),
                'metodo_depreciacao_id' => $metodo->id,
                'bem_patrimonial_id' => $bem->id,
            ]);

            $existe = DepreciacaoBem::query()
                ->where('bem_patrimonial_id', $payload['bem_patrimonial_id'])
                ->whereDate('data_calculo', $payload['data_calculo'])
                ->where('id', '!=', $depreciacao->id)
                ->exists();

            if ($existe) {
                throw ValidationException::withMessages([
                    'data_calculo' => 'Ja existe depreciacao registrada para o bem na data informada.',
                ]);
            }

            $depreciacao->update($payload);

            return $depreciacao->fresh();
        });
    }

    /**
     * Monta a linha de uma competencia a partir do cronograma do bem.
     *
     * Nao existe mais conta propria aqui: o cronograma e a unica fonte da
     * verdade, para a depreciacao avulsa e a automatica nunca divergirem.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    protected function montarPayloadDepreciacao(BemPatrimonial $bem, MetodoDepreciacao $metodo, array $data): array
    {
        $empresaId = (int) ($data['empresa_id'] ?? $bem->empresa_id);

        if ($empresaId !== (int) $bem->empresa_id) {
            throw ValidationException::withMessages([
                'empresa_id' => 'O bem informado nao pertence a empresa enviada.',
            ]);
        }

        $baseRegra = trim((string) ($data['base_regra'] ?? 'fiscal'));
        $competencia = Carbon::parse($data['data_calculo'] ?? now())->startOfMonth();
        $entrada = $this->razaoService->entradasNaEmpresa($empresaId, $bem->id)[$bem->id] ?? null;

        if ($entrada !== null && $competencia->toDateString() < $entrada) {
            throw ValidationException::withMessages([
                'data_calculo' => 'Neste mês o bem ainda era de outra empresa. A depreciação dele está lá.',
            ]);
        }

        $cronograma = $this->cronogramaService->gerar($bem, $baseRegra, $competencia->toDateString());

        if (! $cronograma['depreciavel']) {
            throw ValidationException::withMessages([
                'bem_patrimonial_id' => $cronograma['motivo'] ?? 'O bem informado nao e depreciavel para a regra vigente.',
            ]);
        }

        $inicio = $cronograma['inicio'];

        if ($inicio !== null && $competencia->lt(Carbon::parse($inicio))) {
            throw ValidationException::withMessages([
                'data_calculo' => 'A competencia e anterior ao inicio da depreciacao do bem ('
                    .Carbon::parse($inicio)->format('m/Y').').',
            ]);
        }

        $parcela = null;

        foreach ($cronograma['parcelas'] as $candidata) {
            if ($candidata->competenciaIso() === $competencia->toDateString()) {
                $parcela = $candidata;
                break;
            }
        }

        if (! $parcela instanceof ParcelaDepreciacao) {
            throw ValidationException::withMessages([
                'data_calculo' => 'Nao ha depreciacao para este bem na competencia '.$competencia->format('m/Y')
                    .' (vida util encerrada, bem baixado ou sem producao apontada).',
            ]);
        }

        $regra = $cronograma['regra'];

        return [
            'bem_patrimonial_id' => $bem->id,
            'empresa_id' => $empresaId,
            'base_regra' => $baseRegra,
            'competencia' => $parcela->competenciaIso(),
            'metodo_depreciacao_id' => $metodo->id,
            'regra_depreciacao_id' => $regra['regra_id'] ?? null,
            'metodo' => (string) ($regra['metodo'] ?? 'linha_reta'),
            'valor_aquisicao' => $cronograma['valor_aquisicao'],
            'valor_residual' => $cronograma['valor_residual'],
            'vida_util_anos' => (int) ($regra['vida_util_anos'] ?? 0),
            'taxa_anual' => round((float) ($regra['taxa_anual_percentual'] ?? 0), 4),
            'valor_depreciacao_periodo' => $parcela->valorDepreciacao,
            'valor_depreciado_acumulado' => $parcela->acumulado,
            'valor_contabil' => $parcela->valorContabil,
            'meses_depreciados' => $parcela->mesesDepreciados,
            'data_calculo' => $parcela->ultimoDiaDoMes(),
        ];
    }

    public function obterRegraPadraoPorTipoBem(int $empresaId, ?string $tipoBem): ?RegraDepreciacaoTipoBem
    {
        return $this->obterOuCriarRegraPadraoPorTipoBem($empresaId, $tipoBem);
    }

    public function herdarRegraDepreciacaoParaBem(BemPatrimonial $bem, ?int $usuarioId = null): void
    {
        $this->regraEfetivaResolverService->herdarRegraPadraoParaBem($bem, 'fiscal', $usuarioId);
    }

    protected function resolverMetodoDepreciacao(
        ?int $metodoDepreciacaoId,
        ?BemPatrimonial $bem = null,
        ?array $regraEfetiva = null
    ): MetodoDepreciacao
    {
        if ($metodoDepreciacaoId !== null) {
            return MetodoDepreciacao::query()->findOrFail($metodoDepreciacaoId);
        }

        if ($regraEfetiva && ! empty($regraEfetiva['metodo_depreciacao_id'])) {
            $metodo = MetodoDepreciacao::query()->find((int) $regraEfetiva['metodo_depreciacao_id']);

            if ($metodo) {
                return $metodo;
            }
        }

        if ($bem) {
            $regraEfetiva = $regraEfetiva ?: $this->regraEfetivaResolverService->resolverRegraEfetivaParaBem($bem);

            if (! empty($regraEfetiva['metodo_depreciacao_id'])) {
                $metodo = MetodoDepreciacao::query()->find((int) $regraEfetiva['metodo_depreciacao_id']);
                if ($metodo) {
                    return $metodo;
                }
            }
        }

        return MetodoDepreciacao::query()
            ->where('codigo', 'LINHA_RETA')
            ->firstOrFail();
    }

    protected function resolverVidaUtilPadrao(int $empresaId, int $metodoDepreciacaoId): int
    {
        $parametro = ParametroDepreciacao::query()
            ->where('empresa_id', $empresaId)
            ->where('metodo_depreciacao_id', $metodoDepreciacaoId)
            ->first();

        if (! $parametro) {
            throw ValidationException::withMessages([
                'vida_util_anos' => 'Vida util nao informada e nenhum parametro padrao foi encontrado para a empresa.',
            ]);
        }

        return (int) $parametro->vida_util_padrao;
    }

    protected function resolverRegraPorTipoBem(int $empresaId, ?string $tipoBem): ?RegraDepreciacaoTipoBem
    {
        $tipoBemNormalizado = trim((string) $tipoBem);

        if ($tipoBemNormalizado === '') {
            return null;
        }

        $query = RegraDepreciacaoTipoBem::query()
            ->with('metodoDepreciacao')
            ->where('empresa_id', $empresaId)
            // Regra de produto (caminhao, ferramenta) nao e a regra do tipo.
            ->whereNull('tipo_produto_id')
            ->where(fn ($q) => $this->filtrarTipo($q, $empresaId, $tipoBemNormalizado));

        if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'base_regra')) {
            $query->where('base_regra', 'fiscal');
        }
        if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'ativo')) {
            $query->where('ativo', true);
        }
        if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'data_inicio_vigencia')) {
            $query->whereDate('data_inicio_vigencia', '<=', now()->toDateString())
                ->orderByDesc('data_inicio_vigencia');
        }
        if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'data_fim_vigencia')) {
            $query->where(function ($scope): void {
                $scope->whereNull('data_fim_vigencia')
                    ->orWhereDate('data_fim_vigencia', '>=', now()->toDateString());
            });
        }

        return $query->orderByDesc('id')->first();
    }

    /** Pelo tipo cadastrado ou pelo nome: tipo renomeado continua com a sua regra. */
    private function filtrarTipo($query, int $empresaId, string $tipoBem): void
    {
        $nome = [TiposBensPadraoService::normalizar($tipoBem)];

        $query->whereRaw(TiposBensPadraoService::semAcento('tipo_bem'), $nome)
            ->orWhereIn('tipo_bem_id', TipoBemPatrimonial::query()
                ->select('id')
                ->where('empresa_id', $empresaId)
                ->whereRaw(TiposBensPadraoService::semAcento('nome'), $nome));
    }

    public function obterOuCriarRegraPadraoPorTipoBem(int $empresaId, ?string $tipoBem): ?RegraDepreciacaoTipoBem
    {
        $tipoBemNormalizado = trim((string) $tipoBem);

        if ($tipoBemNormalizado === '') {
            return null;
        }

        $regraExistente = $this->resolverRegraPorTipoBem($empresaId, $tipoBemNormalizado);

        if ($regraExistente) {
            return $regraExistente;
        }

        // Regra desativada ou encerrada foi decisao de alguem: nao se cria outra.
        $jaTeveRegra = RegraDepreciacaoTipoBem::query()
            ->where('empresa_id', $empresaId)
            ->whereNull('tipo_produto_id')
            ->where(fn ($q) => $this->filtrarTipo($q, $empresaId, $tipoBemNormalizado))
            ->exists();

        if ($jaTeveRegra) {
            return null;
        }

        $preset = $this->obterPresetPadraoPorTipoBem($tipoBemNormalizado);

        if (! $preset) {
            return null;
        }

        $metodoLinhaReta = MetodoDepreciacao::query()
            ->where('codigo', 'LINHA_RETA')
            ->first();

        if (! $metodoLinhaReta) {
            return null;
        }

        try {
            $depreciavel = ! str_contains($this->normalizarTipoBem($preset['nome_exibicao']), 'terreno');
            $taxaPadrao = $depreciavel ? round(100 / $preset['vida_util_anos'], 4) : 0.0;

            $tipoBemModel = null;
            if (Schema::hasTable('tipos_bens_patrimoniais')) {
                $tipoBemModel = app(TiposBensPadraoService::class)->localizarOuCriar($empresaId, $preset['nome_exibicao']);
            }

            $dadosRegra = [
                'empresa_id' => $empresaId,
                'tipo_bem' => $preset['nome_exibicao'],
                'metodo_depreciacao_id' => $metodoLinhaReta->id,
                'vida_util_anos' => $preset['vida_util_anos'],
                'taxa_anual' => $taxaPadrao,
                'valor_residual_percentual' => $preset['valor_residual_percentual'],
            ];

            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'tipo_bem_id')) {
                $dadosRegra['tipo_bem_id'] = $tipoBemModel?->id;
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'nome_regra')) {
                $dadosRegra['nome_regra'] = "Regra padrao fiscal - {$preset['nome_exibicao']}";
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'base_regra')) {
                $dadosRegra['base_regra'] = 'fiscal';
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'metodo_depreciacao')) {
                $dadosRegra['metodo_depreciacao'] = 'linha_reta';
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'taxa_anual_percentual')) {
                $dadosRegra['taxa_anual_percentual'] = $taxaPadrao;
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'depreciavel')) {
                $dadosRegra['depreciavel'] = $depreciavel;
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'requer_override_manual')) {
                $dadosRegra['requer_override_manual'] = false;
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'data_inicio_vigencia')) {
                $dadosRegra['data_inicio_vigencia'] = now()->toDateString();
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'ativo')) {
                $dadosRegra['ativo'] = true;
            }
            $dadosRegra['observacoes'] = $preset['observacoes'] ?? null;

            $regraCriada = RegraDepreciacaoTipoBem::query()->create($dadosRegra);

            return $regraCriada->load('metodoDepreciacao');
        } catch (\Throwable) {
            return $this->resolverRegraPorTipoBem($empresaId, $tipoBemNormalizado);
        }
    }

    public function sincronizarRegrasPadraoPorEmpresa(int $empresaId): int
    {
        $metodoLinhaReta = MetodoDepreciacao::query()
            ->where('codigo', 'LINHA_RETA')
            ->first();

        if (! $metodoLinhaReta) {
            return 0;
        }

        app(TiposBensPadraoService::class)->sincronizar($empresaId);

        $tiposBase = collect(self::PRESETS_TIPO_BEM)
            ->map(fn (array $preset): string => (string) $preset['nome']);

        if (Schema::hasTable('tipos_bens_patrimoniais')) {
            $tiposBase = $tiposBase->merge(
                TipoBemPatrimonial::query()
                    ->where('empresa_id', $empresaId)
                    ->pluck('nome')
                    ->map(fn (?string $nome): string => trim((string) $nome)),
            );
        }

        $tipos = $tiposBase->merge(
            BemPatrimonial::query()
                ->where('empresa_id', $empresaId)
                ->whereNotNull('categoria')
                ->pluck('categoria')
                ->map(fn (?string $categoria): string => trim((string) $categoria)),
        )
            ->filter(fn (string $tipo): bool => $tipo !== '')
            ->unique(fn (string $tipo): string => $this->normalizarTipoBem($tipo))
            ->values();

        $mapaExistentes = RegraDepreciacaoTipoBem::query()
            ->where('empresa_id', $empresaId)
            ->whereNull('tipo_produto_id')
            ->with('tipoBemPatrimonial')
            ->get()
            ->flatMap(fn (RegraDepreciacaoTipoBem $regra): array => [
                $this->normalizarTipoBem((string) $regra->tipo_bem),
                $this->normalizarTipoBem($regra->tipoBemPatrimonial?->nome),
            ])
            ->mapWithKeys(fn (string $tipo): array => [$tipo => true]);

        $novasRegras = [];

        foreach ($tipos as $tipoBem) {
            $chaveTipo = $this->normalizarTipoBem($tipoBem);
            $preset = $this->obterPresetPadraoPorTipoBem($tipoBem);

            if (! $preset || $mapaExistentes->has($chaveTipo)) {
                continue;
            }

            $depreciavel = ! str_contains($chaveTipo, 'terreno');
            $taxaPadrao = $depreciavel ? round(100 / $preset['vida_util_anos'], 4) : 0.0;
            $tipoBemModel = null;
            if (Schema::hasTable('tipos_bens_patrimoniais')) {
                $tipoBemModel = app(TiposBensPadraoService::class)->localizarOuCriar($empresaId, $preset['nome_exibicao']);
            }

            $mapaExistentes->put($chaveTipo, true);
            $dadosRegra = [
                'empresa_id' => $empresaId,
                'tipo_bem' => $preset['nome_exibicao'],
                'metodo_depreciacao_id' => $metodoLinhaReta->id,
                'vida_util_anos' => $preset['vida_util_anos'],
                'taxa_anual' => $taxaPadrao,
                'valor_residual_percentual' => $preset['valor_residual_percentual'],
                'created_at' => now(),
                'updated_at' => now(),
            ];

            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'tipo_bem_id')) {
                $dadosRegra['tipo_bem_id'] = $tipoBemModel?->id;
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'nome_regra')) {
                $dadosRegra['nome_regra'] = "Regra padrao fiscal - {$preset['nome_exibicao']}";
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'base_regra')) {
                $dadosRegra['base_regra'] = 'fiscal';
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'metodo_depreciacao')) {
                $dadosRegra['metodo_depreciacao'] = 'linha_reta';
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'taxa_anual_percentual')) {
                $dadosRegra['taxa_anual_percentual'] = $taxaPadrao;
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'depreciavel')) {
                $dadosRegra['depreciavel'] = $depreciavel;
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'requer_override_manual')) {
                $dadosRegra['requer_override_manual'] = false;
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'data_inicio_vigencia')) {
                $dadosRegra['data_inicio_vigencia'] = now()->toDateString();
            }
            if (Schema::hasColumn('regras_depreciacao_tipos_bens', 'ativo')) {
                $dadosRegra['ativo'] = true;
            }
            $dadosRegra['observacoes'] = $preset['observacoes'] ?? null;

            $novasRegras[] = $dadosRegra;
        }

        if ($novasRegras === []) {
            return 0;
        }

        // Duas telas abertas juntas podem chegar aqui ao mesmo tempo.
        $criadas = RegraDepreciacaoTipoBem::query()->insertOrIgnore($novasRegras);

        // Bem cadastrado antes de existir a regra ganha a vida util na lista.
        foreach ($novasRegras as $regra) {
            BemPatrimonial::query()
                ->where('empresa_id', $empresaId)
                ->whereNull('vida_util_anos')
                ->whereRaw(TiposBensPadraoService::semAcento('categoria'), [TiposBensPadraoService::normalizar($regra['tipo_bem'])])
                ->update(['vida_util_anos' => $regra['vida_util_anos']]);
        }

        return $criadas;
    }

    public function obterPresetPadraoPorTipoBem(?string $tipoBem): ?array
    {
        $tipoNormalizado = $this->normalizarTipoBem($tipoBem);

        if ($tipoNormalizado === '') {
            return null;
        }

        if (str_contains($tipoNormalizado, 'terreno')) {
            return [
                'chave' => 'terrenos',
                'nome_exibicao' => $tipoNormalizado === 'terrenos' ? 'Terrenos' : trim((string) $tipoBem),
                'vida_util_anos' => 1,
                'valor_residual_percentual' => 0.0,
            ];
        }

        if (str_contains($tipoNormalizado, 'edificacao') || str_contains($tipoNormalizado, 'predio')) {
            return [
                'chave' => 'edificacoes',
                'nome_exibicao' => $tipoNormalizado === 'edificacoes' ? 'Edificacoes' : trim((string) $tipoBem),
                'vida_util_anos' => 25,
                'valor_residual_percentual' => 0.0,
            ];
        }

        foreach (self::PRESETS_TIPO_BEM as $chave => $preset) {
            if ($tipoNormalizado === $chave || str_contains($tipoNormalizado, $chave)) {
                return [
                    'chave' => $chave,
                    // "Equipamentos de palco" usa a taxa de Equipamentos, mas a regra e dele.
                    'nome_exibicao' => $tipoNormalizado === $chave ? (string) $preset['nome'] : trim((string) $tipoBem),
                    'vida_util_anos' => (int) $preset['vida_util_anos'],
                    'valor_residual_percentual' => (float) $preset['valor_residual_percentual'],
                ];
            }
        }

        return [
            'chave' => $tipoNormalizado,
            'nome_exibicao' => trim((string) $tipoBem),
            'vida_util_anos' => self::VIDA_UTIL_TIPO_NOVO,
            'valor_residual_percentual' => 0.0,
            'observacoes' => self::OBSERVACAO_TIPO_NOVO,
        ];
    }

    protected function normalizarTipoBem(?string $tipoBem): string
    {
        $valor = Str::ascii(Str::lower(trim((string) $tipoBem)));

        return (string) preg_replace('/[^a-z0-9]+/', '', $valor);
    }

    protected function validarVidaUtil(int $vidaUtilAnos): void
    {
        if ($vidaUtilAnos <= 0) {
            throw ValidationException::withMessages([
                'vida_util_anos' => 'A vida util deve ser maior que zero.',
            ]);
        }
    }
}
