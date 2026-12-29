<?php

namespace App\Domain\AssetMovements\Services;

use App\Domain\AssetMovements\Models\ResponsabilidadeBem;
use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\AssetRegistry\Models\PlaquetaPatrimonial;
use App\Domain\AssetRegistry\Models\TipoProduto;
use App\Domain\Depreciation\Services\DepreciacaoService;
use App\Domain\Depreciation\Services\RazaoDepreciacaoService;
use App\Domain\Depreciation\Services\TiposBensPadraoService;
use App\Domain\Inventory\Models\Inventario;
use App\Domain\Organization\Models\Empresa;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Leva o bem, com tudo o que e dele, de uma empresa para outra.
 *
 * O que ja aconteceu fica na empresa em que aconteceu: termos, inventarios,
 * historico de local e a depreciacao dos meses anteriores.
 */
class MudancaDeEmpresaService
{
    /** Pertencem ao bem, e nao a um acontecimento: vao junto. */
    private const VAO_JUNTO = ['parametros_depreciacao_bens', 'eventos_valor_bens', 'producoes_bens'];

    public function __construct(
        private readonly RazaoDepreciacaoService $razao,
        private readonly DepreciacaoService $depreciacao,
        private readonly TiposBensPadraoService $tiposBens,
    ) {
    }

    /** Foto, documento e etiqueta acompanham o bem, tambem entre filiais. */
    public function levarAnexos(BemPatrimonial $bem, int $empresaId, int $filialId): void
    {
        foreach (['bem_patrimonial_imagens', 'bem_patrimonial_documentos', 'plaquetas_patrimoniais'] as $tabela) {
            DB::table($tabela)->where('bem_patrimonial_id', $bem->id)->update(['empresa_id' => $empresaId, 'filial_id' => $filialId]);
        }
    }

    /**
     * @param array{filial_id: int, unidade_administrativa_id: int, departamento_id: int, local_id: int} $lugar
     */
    public function mudar(BemPatrimonial $bem, int $empresaId, array $lugar, ?int $responsavelId, string $data): void
    {
        $origemId = (int) $bem->empresa_id;
        $destino = Empresa::query()->findOrFail($empresaId);

        $this->garantirForaDeInventario($bem);
        $this->garantirNumeroLivre($bem, $destino);
        $this->razao->encerrarNaEmpresa($bem, $empresaId, $data);

        ResponsabilidadeBem::query()
            ->where('bem_patrimonial_id', $bem->id)
            ->where('empresa_id', $origemId)
            ->whereNull('data_fim')
            ->get()
            ->each(fn (ResponsabilidadeBem $atual) => $atual->update([
                'data_fim' => max($data, $atual->data_inicio->toDateString()),
            ]));

        $this->levarAnexos($bem, $empresaId, $lugar['filial_id']);

        foreach (self::VAO_JUNTO as $tabela) {
            DB::table($tabela)->where('bem_patrimonial_id', $bem->id)->update(['empresa_id' => $empresaId]);
        }

        $bem->update($lugar + [
            'empresa_id' => $empresaId,
            'responsavel_id' => $responsavelId,
            'tipo_produto_id' => $this->produtoEquivalente($bem, $empresaId),
        ]);

        // A regra e a da empresa em que o bem esta; a escolhida a mao continua.
        $this->depreciacao->obterRegraPadraoPorTipoBem($empresaId, $bem->categoria);
        $this->depreciacao->herdarRegraDepreciacaoParaBem($bem->fresh());
    }

    private function garantirForaDeInventario(BemPatrimonial $bem): void
    {
        $inventario = Inventario::query()
            ->where('empresa_id', $bem->empresa_id)
            ->whereIn('status', ['ABERTO', 'EM_ANDAMENTO'])
            ->whereExists(fn ($consulta) => $consulta->selectRaw('1')->from('inventario_itens')
                ->whereColumn('inventario_itens.inventario_id', 'inventarios.id')
                ->where('inventario_itens.bem_patrimonial_id', $bem->id))
            ->first();

        if ($inventario !== null) {
            throw ValidationException::withMessages(['bens' => sprintf(
                'O bem %s está no inventário "%s", que ainda está aberto. Finalize o inventário antes de mudar o bem de empresa.',
                $bem->numero_tombo,
                $inventario->nome,
            )]);
        }
    }

    /** O numero esta colado no bem: se ja existe na outra empresa, quem decide e a pessoa. */
    private function garantirNumeroLivre(BemPatrimonial $bem, Empresa $destino): void
    {
        $repetido = BemPatrimonial::query()->where('empresa_id', $destino->id)->where('numero_tombo', $bem->numero_tombo)->exists();

        foreach (PlaquetaPatrimonial::query()->where('bem_patrimonial_id', $bem->id)->get() as $etiqueta) {
            $repetido = $repetido || PlaquetaPatrimonial::query()
                ->where('empresa_id', $destino->id)
                ->where(fn ($consulta) => $consulta
                    ->where('codigo_plaqueta', $etiqueta->codigo_plaqueta)
                    ->when($etiqueta->numero_plaqueta, fn ($q, $numero) => $q->orWhere('numero_plaqueta', $numero))
                    ->when($etiqueta->codigo_barras_conteudo, fn ($q, $codigo) => $q->orWhere('codigo_barras_conteudo', $codigo)))
                ->exists();
        }

        if ($repetido) {
            throw ValidationException::withMessages(['bens' => sprintf(
                'O número %s já é usado em %s. Troque a etiqueta do bem antes de transferir.',
                $bem->numero_tombo,
                $destino->nome_fantasia,
            )]);
        }
    }

    /** O nome do bem vem do produto, e cada empresa tem os seus. */
    private function produtoEquivalente(BemPatrimonial $bem, int $empresaId): ?int
    {
        $produto = $bem->tipoProduto;

        if ($produto === null) {
            return null;
        }

        $tipoBem = trim((string) $bem->categoria) !== '' ? $this->tiposBens->localizarOuCriar($empresaId, trim((string) $bem->categoria)) : null;
        $iguais = TipoProduto::query()->where('empresa_id', $empresaId)->orderBy('id')->get()
            ->filter(fn (TipoProduto $outro): bool => TiposBensPadraoService::normalizar($outro->nome) === TiposBensPadraoService::normalizar($produto->nome));

        return ($iguais->firstWhere('tipo_bem_id', $tipoBem?->id) ?? $iguais->firstWhere('tipo_bem_id', null) ?? TipoProduto::query()->create([
            'empresa_id' => $empresaId,
            'tipo_bem_id' => $tipoBem?->id,
            'nome' => $produto->nome,
            'descricao' => $produto->descricao,
            'ativo' => true,
        ]))->id;
    }

    /** Desfeita a mudanca, a responsabilidade encerrada por ela volta a valer. */
    public function reabrirResponsabilidade(BemPatrimonial $bem, string $data): void
    {
        if ($bem->responsavel_id === null) {
            return;
        }

        ResponsabilidadeBem::query()
            ->where('bem_patrimonial_id', $bem->id)
            ->where('empresa_id', $bem->empresa_id)
            ->where('responsavel_id', $bem->responsavel_id)
            ->whereDate('data_fim', '>=', Carbon::parse($data)->toDateString())
            ->orderByDesc('id')
            ->first()
            ?->update(['data_fim' => null]);
    }
}
