<?php

namespace App\Domain\Depreciation\Console;

use App\Domain\Audit\Models\LogOperacaoPatrimonial;
use App\Domain\Depreciation\Models\DepreciacaoBem;
use App\Domain\Depreciation\Services\DepreciacaoService;
use App\Domain\Depreciation\Services\RazaoDepreciacaoService;
use Illuminate\Console\Command;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Apuracao automatica da depreciacao, sem operador.
 *
 * Roda pelo agendador do proprio sistema (routes/console.php + servico
 * "scheduler" do docker-compose). Para cada empresa com bens e cada base com
 * regra (fiscal sempre; societaria se houver regra), apura tudo o que falta
 * ate o MES ANTERIOR — o mes corrente ainda nao terminou.
 *
 * E o mesmo calculo do botao "Apurar ate esta competencia": idempotente
 * (rodar de novo atualiza, nao duplica) e nunca toca competencia fechada.
 * Fechar o mes continua sendo decisao humana, na tela.
 */
class ApurarDepreciacaoCommand extends Command
{
    protected $signature = 'depreciacao:apurar
        {--ate= : Competencia final (AAAA-MM). Padrao: mes anterior}
        {--empresa= : Apura so esta empresa (id)}';

    protected $description = 'Apura a depreciacao de todas as empresas ate o mes anterior (automatico)';

    public function handle(RazaoDepreciacaoService $razao, DepreciacaoService $depreciacao): int
    {
        $ate = $this->option('ate')
            ? Carbon::createFromFormat('Y-m', (string) $this->option('ate'))->endOfMonth()
            : now()->subMonthNoOverflow()->endOfMonth();

        $empresas = DB::table('bens_patrimoniais')
            ->when($this->option('empresa'), fn ($q) => $q->where('empresa_id', (int) $this->option('empresa')))
            ->distinct()
            ->orderBy('empresa_id')
            ->pluck('empresa_id');

        if ($empresas->isEmpty()) {
            $this->info('Nenhuma empresa com bens: nada a apurar.');

            return self::SUCCESS;
        }

        $falhas = 0;

        foreach ($empresas as $empresaId) {
            // Tipo de bem ainda sem regra ganha a padrao antes da conta.
            try {
                $depreciacao->sincronizarRegrasPadraoPorEmpresa((int) $empresaId);
            } catch (Throwable $erro) {
                $falhas++;
                $this->error(sprintf('Empresa %d · regras: %s', $empresaId, $erro->getMessage()));
                Log::error('Criacao automatica de regras de depreciacao falhou', ['empresa_id' => $empresaId, 'erro' => $erro->getMessage()]);
            }

            foreach ($this->bases((int) $empresaId) as $base) {
                try {
                    $linhasAntes = $this->linhas((int) $empresaId, $base);
                    $resultado = $razao->processarAte((int) $empresaId, $ate->toDateString(), $base);
                    $novas = $this->linhas((int) $empresaId, $base) - $linhasAntes;

                    $this->line(sprintf(
                        'Empresa %d · %s · até %s: %d competência(s), %d lançamento(s) novo(s), R$ %s no período.',
                        $empresaId,
                        $base,
                        $ate->format('m/Y'),
                        $resultado['competencias_processadas'],
                        $novas,
                        number_format((float) $resultado['valor_total'], 2, ',', '.'),
                    ));

                    // Trilha de eventos so quando algo novo entrou: a rotina roda
                    // todo dia e recalcular meses ja apurados nao e noticia.
                    if ($novas > 0) {
                        $this->registrarNaTrilha((int) $empresaId, $base, $ate, $resultado, $novas);
                    }
                } catch (Throwable $erro) {
                    $falhas++;
                    $this->error(sprintf('Empresa %d · %s: %s', $empresaId, $base, $erro->getMessage()));
                    Log::error('Apuracao automatica da depreciacao falhou', [
                        'empresa_id' => $empresaId,
                        'base_regra' => $base,
                        'ate' => $ate->toDateString(),
                        'erro' => $erro->getMessage(),
                    ]);
                }
            }
        }

        return $falhas > 0 ? self::FAILURE : self::SUCCESS;
    }

    /** @return list<string> */
    private function bases(int $empresaId): array
    {
        $temSocietaria = DB::table('regras_depreciacao_tipos_bens')
            ->where('empresa_id', $empresaId)
            ->where('base_regra', 'contabil')
            ->where('ativo', true)
            ->exists();

        return $temSocietaria ? ['fiscal', 'contabil'] : ['fiscal'];
    }

    private function linhas(int $empresaId, string $base): int
    {
        return DepreciacaoBem::query()
            ->where('empresa_id', $empresaId)
            ->where('base_regra', $base)
            ->count();
    }

    /** @param array<string, mixed> $resultado */
    private function registrarNaTrilha(int $empresaId, string $base, Carbon $ate, array $resultado, int $novas): void
    {
        LogOperacaoPatrimonial::query()->create([
            'empresa_id' => $empresaId,
            'usuario_id' => null,
            'operacao' => 'DEPRECIACAO_APURADA_AUTOMATICAMENTE',
            'entidade' => 'depreciacao',
            'entidade_id' => null,
            'dados_anteriores' => null,
            'dados_novos' => [
                'base_regra' => $base,
                'ate' => $ate->format('Y-m'),
                'competencias_processadas' => $resultado['competencias_processadas'],
                'lancamentos_novos' => $novas,
                'valor_total_periodo' => $resultado['valor_total'],
            ],
        ]);
    }
}
