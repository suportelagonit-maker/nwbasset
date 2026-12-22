<?php

namespace App\Domain\AssetRegistry\Controllers;

use App\Domain\AssetMovements\Models\TermoEntregaItem;
use App\Domain\AssetMovements\Services\TermoEntregaService;
use App\Domain\Audit\Services\LogOperacaoPatrimonialService;
use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\AssetRegistry\Models\PlaquetaPatrimonial;
use App\Domain\AssetRegistry\Services\PlaquetaPatrimonialService;
use App\Domain\AssetRegistry\Requests\StoreBemPatrimonialRequest;
use App\Domain\AssetRegistry\Requests\UpdateBemPatrimonialRequest;
use App\Domain\AssetRegistry\Resources\BemPatrimonialResource;
use App\Domain\Depreciation\Services\DepreciacaoService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class BemPatrimonialController extends Controller
{
    public function __construct(
        private readonly LogOperacaoPatrimonialService $logOperacaoPatrimonialService,
        private readonly DepreciacaoService $depreciacaoService,
        private readonly PlaquetaPatrimonialService $plaquetaService,
    ) {
    }

    public function index(Request $request)
    {
        $query = BemPatrimonial::query()
            ->with(['imagens', 'documentos', 'tipoProduto', 'itemTermoAtivo.termo'])
            ->orderBy('numero_tombo');
        $this->empresaContext()->aplicarFiltroEmpresa($query);

        if ($request->filled('filial_id')) {
            $query->where('filial_id', $request->integer('filial_id'));
        }

        if ($request->filled('local_id')) {
            $query->where('local_id', $request->integer('local_id'));
        }

        return BemPatrimonialResource::collection($query->paginate($request->integer('per_page', 15)));
    }

    public function store(StoreBemPatrimonialRequest $request): BemPatrimonialResource
    {
        $dados = $request->validated();
        $regraDepreciacao = $this->depreciacaoService->obterRegraPadraoPorTipoBem(
            (int) $dados['empresa_id'],
            $dados['categoria'] ?? null,
        );
        $valorAquisicao = (float) ($dados['valor_aquisicao'] ?? 0);
        $valorResidualInformado = array_key_exists('valor_residual', $dados) && $dados['valor_residual'] !== null;
        $valorResidualPadrao = $regraDepreciacao
            ? round($valorAquisicao * ((float) $regraDepreciacao->valor_residual_percentual / 100), 2)
            : 0;
        $vidaUtilInformada = array_key_exists('vida_util_anos', $dados) && (int) $dados['vida_util_anos'] > 0
            ? (int) $dados['vida_util_anos']
            : null;

        $bem = DB::transaction(function () use ($dados, $valorAquisicao, $valorResidualInformado, $valorResidualPadrao, $vidaUtilInformada, $regraDepreciacao): BemPatrimonial {
            $bem = BemPatrimonial::query()->create([
                ...$dados,
                'valor_aquisicao' => $valorAquisicao,
                'valor_residual' => $valorResidualInformado ? (float) $dados['valor_residual'] : $valorResidualPadrao,
                'vida_util_anos' => $vidaUtilInformada ?? $regraDepreciacao?->vida_util_anos,
                'status_bem' => $dados['status_bem'] ?? 'ativo',
                'estado_conservacao' => $dados['estado_conservacao'] ?? 'bom',
            ]);

            $this->vincularPlaquetaDoTombo($bem);

            return $bem;
        });

        $usuarioId = $request->user()?->id ? (int) $request->user()->id : null;
        $this->depreciacaoService->herdarRegraDepreciacaoParaBem($bem, $usuarioId);

        $this->logOperacaoPatrimonialService->registrar(
            'CADASTRO_BEM',
            $bem,
            $bem->empresa_id,
            [],
            $bem->toArray(),
        );

        return new BemPatrimonialResource($bem->load(['imagens', 'documentos']));
    }

    public function show(BemPatrimonial $bem): BemPatrimonialResource
    {
        $this->empresaContext()->garantirModelDaEmpresa($bem);

        return new BemPatrimonialResource($bem->load(['imagens', 'documentos']));
    }

    /** Ficha do bem a partir da etiqueta lida pela camera. */
    public function porEtiqueta(Request $request): JsonResponse
    {
        $dados = $request->validate(['codigo' => ['required', 'string', 'max:255']]);
        $bem = $this->plaquetaService->localizarBemDaEmpresa($dados['codigo'], (int) $request->attributes->get('empresa_id'));

        abort_if($bem === null, 404, 'Nenhum bem desta empresa corresponde a esta etiqueta.');

        $bem->load(['imagens', 'local:id,nome', 'departamento:id,nome', 'filial:id,nome', 'responsavel:id,nome']);

        return response()->json(['data' => [
            'id' => $bem->id,
            'numero_tombo' => $bem->numero_tombo,
            'numero_serie' => $bem->numero_serie,
            'nome' => $bem->nome,
            'descricao' => $bem->descricao,
            'categoria' => $bem->categoria,
            'marca' => $bem->marca,
            'modelo' => $bem->modelo,
            'status_bem' => $bem->status_bem,
            'estado_conservacao' => $bem->estado_conservacao,
            'local' => $bem->local?->nome,
            'departamento' => $bem->departamento?->nome,
            'filial' => $bem->filial?->nome,
            'responsavel' => $bem->responsavel?->nome,
            'forma_aquisicao' => $bem->forma_aquisicao,
            'imagem_url' => $bem->imagens->first()?->url,
        ]]);
    }

    public function update(UpdateBemPatrimonialRequest $request, BemPatrimonial $bem): BemPatrimonialResource
    {
        $this->empresaContext()->garantirModelDaEmpresa($bem);

        DB::transaction(function () use ($bem, $request): void {
            // Campo apagado na tela chega nulo, mas estas colunas nao aceitam
            // nulo: valor vazio e zero; situacao vazia mantem a que estava.
            $dados = $request->validated();
            foreach (['valor_aquisicao' => 0, 'valor_residual' => 0, 'status_bem' => $bem->status_bem, 'estado_conservacao' => $bem->estado_conservacao] as $campo => $padrao) {
                if (array_key_exists($campo, $dados) && $dados[$campo] === null) {
                    $dados[$campo] = $padrao;
                }
            }

            if (array_key_exists('responsavel_id', $dados) && (int) $dados['responsavel_id'] !== (int) $bem->responsavel_id) {
                app(TermoEntregaService::class)->garantirForaDeTermo($bem->id, 'responsavel_id');
            }

            $bem->update($dados);

            if ($bem->wasChanged('numero_tombo')) {
                $this->vincularPlaquetaDoTombo($bem);
            }
        });

        return new BemPatrimonialResource($bem->fresh()->load(['imagens', 'documentos']));
    }

    /**
     * O formulário do bem escolhe a plaqueta "disponível" e grava o número dela
     * em numero_tombo. Sem isto a plaqueta ficava EM_ESTOQUE, sem bem: a
     * etiqueta não abria o bem na consulta e a contagem do inventário não a
     * reconhecia pelo código de barras.
     *
     * Só vincula plaqueta livre (ou já deste bem); tombo digitado que não
     * corresponde a plaqueta nenhuma segue valendo, como antes.
     */
    private function vincularPlaquetaDoTombo(BemPatrimonial $bem): void
    {
        $tombo = trim((string) $bem->numero_tombo);

        if ($tombo === '') {
            return;
        }

        $plaqueta = PlaquetaPatrimonial::query()
            ->where('empresa_id', $bem->empresa_id)
            ->where(fn ($q) => $q->where('numero_plaqueta', $tombo)->orWhere('codigo_plaqueta', $tombo))
            ->where(fn ($q) => $q->whereNull('bem_patrimonial_id')->orWhere('bem_patrimonial_id', $bem->id))
            ->orderBy('id')
            ->first();

        if ($plaqueta === null) {
            return;
        }

        $this->plaquetaService->vincularPlaquetaExistente([
            'empresa_id' => $bem->empresa_id,
            'bem_patrimonial_id' => $bem->id,
            'plaqueta_id' => $plaqueta->id,
        ]);
    }

    public function destroy(BemPatrimonial $bem): JsonResponse
    {
        $this->empresaContext()->garantirModelDaEmpresa($bem);
        $this->garantirExclusaoPermitida($bem);

        $dadosAnteriores = $bem->toArray();
        $bem->delete();

        $this->logOperacaoPatrimonialService->registrar(
            'EXCLUSAO_BEM',
            $bem,
            $bem->empresa_id,
            $dadosAnteriores,
            [],
        );

        return response()->json(['message' => 'Bem patrimonial removido com sucesso.']);
    }

    /**
     * Excluir serve para desfazer um cadastro errado. Bem que ja tem historia
     * (movimentacao, baixa, mes fechado, inventario concluido) sai por Baixa:
     * apagar levaria junto a depreciacao fechada e a rastreabilidade.
     */
    private function garantirExclusaoPermitida(BemPatrimonial $bem): void
    {
        $motivo = match (true) {
            $bem->baixas()->exists() => 'ele tem baixa registrada',
            TermoEntregaItem::query()->where('bem_patrimonial_id', $bem->id)->exists() => 'ele faz parte de um termo de entrega',
            $bem->transferencias()->exists() => 'ele já foi transferido',
            $bem->depreciacoes()->whereNotNull('fechado_em')->exists() => 'ele tem depreciação em mês fechado',
            $bem->inventarioItens()->whereHas('inventario', fn ($q) => $q->where('status', 'FINALIZADO'))->exists() => 'ele faz parte de um inventário finalizado',
            default => null,
        };

        abort_if($motivo !== null, 409, 'Não é possível excluir este bem porque '.$motivo.'. Para tirá-lo do patrimônio, registre uma baixa.');
    }
}
