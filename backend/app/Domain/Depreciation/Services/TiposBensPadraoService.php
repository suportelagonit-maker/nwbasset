<?php

namespace App\Domain\Depreciation\Services;

use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Depreciation\Models\RegraDepreciacaoTipoBem;
use App\Domain\Depreciation\Models\TipoBemPatrimonial;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/** Garante que a empresa tenha os tipos de bem padrao e os que ja usa. */
class TiposBensPadraoService
{
    public const TIPOS = [
        'Equipamentos',
        'Informática',
        'Veículos',
        'Mobiliário',
        'Utensílios',
        'Terrenos',
        'Edificações',
        'Imóveis',
    ];

    public function sincronizar(int $empresaId): void
    {
        DB::transaction(function () use ($empresaId): void {
            // O cadastro de bem consulta tipos e produtos ao mesmo tempo: sem a
            // trava, as duas consultas criavam os padroes em duplicidade.
            DB::select('select pg_advisory_xact_lock(?, ?)', [7301, $empresaId]);

            $indice = TipoBemPatrimonial::query()
                ->where('empresa_id', $empresaId)
                ->pluck('nome')
                ->mapWithKeys(fn (string $nome): array => [self::normalizar($nome) => true])
                ->all();

            $inserir = [];

            foreach ($this->nomes($empresaId) as $nome) {
                $chave = self::normalizar($nome);

                if (isset($indice[$chave])) {
                    continue;
                }

                $indice[$chave] = true;
                $inserir[] = ['empresa_id' => $empresaId, 'nome' => $nome, 'created_at' => now(), 'updated_at' => now()];
            }

            if ($inserir !== []) {
                TipoBemPatrimonial::query()->insert($inserir);
            }
        });
    }

    /** "Informatica" e "Informática" sao o mesmo tipo: nao cria duplicado. */
    public function localizarOuCriar(int $empresaId, string $nome): TipoBemPatrimonial
    {
        return TipoBemPatrimonial::query()
            ->where('empresa_id', $empresaId)
            ->get()
            ->first(fn (TipoBemPatrimonial $tipo): bool => self::normalizar($tipo->nome) === self::normalizar($nome))
            ?? TipoBemPatrimonial::query()->create(['empresa_id' => $empresaId, 'nome' => $nome]);
    }

    /** @return array<int, string> */
    public function nomes(int $empresaId): array
    {
        return collect(self::TIPOS)
            ->merge(BemPatrimonial::query()->where('empresa_id', $empresaId)->whereNotNull('categoria')->distinct()->pluck('categoria'))
            ->merge(RegraDepreciacaoTipoBem::query()->where('empresa_id', $empresaId)->distinct()->pluck('tipo_bem'))
            ->map(static fn (?string $nome): string => trim((string) $nome))
            ->filter(static fn (string $nome): bool => $nome !== '')
            ->unique(static fn (string $nome): string => self::normalizar($nome))
            ->values()
            ->all();
    }

    /**
     * Comparacao no banco sem diferenciar acento nem maiuscula: a regra
     * "Informatica" vale para o bem "Informática". Use com normalizar().
     */
    public static function semAcento(string $coluna): string
    {
        return "translate(LOWER(TRIM({$coluna})), 'áàâãäéèêëíìîïóòôõöúùûüç', 'aaaaaeeeeiiiiooooouuuuc') = ?";
    }

    public static function normalizar(string $valor): string
    {
        return Str::lower(Str::ascii(trim($valor)));
    }
}
