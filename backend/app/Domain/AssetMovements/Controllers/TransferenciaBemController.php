<?php

namespace App\Domain\AssetMovements\Controllers;

use App\Domain\AssetMovements\Models\TransferenciaBem;
use App\Domain\AssetMovements\Queries\OpcoesDeMovimentacaoQuery;
use App\Domain\AssetMovements\Requests\MoverBensRequest;
use App\Domain\AssetMovements\Requests\StoreTransferenciaBemRequest;
use App\Domain\AssetMovements\Requests\UpdateTransferenciaBemRequest;
use App\Domain\AssetMovements\Resources\TransferenciaBemResource;
use App\Domain\AssetMovements\Services\BemMovimentacaoService;
use App\Domain\Auth\Models\Usuario;
use App\Domain\Organization\Models\Empresa;
use App\Http\Controllers\Controller;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TransferenciaBemController extends Controller
{
    public function __construct(private readonly BemMovimentacaoService $bemMovimentacaoService)
    {
    }

    /** As que sairam da empresa e as que chegaram nela. */
    public function index(Request $request)
    {
        $empresaId = (int) $request->attributes->get('empresa_id');
        $query = TransferenciaBem::query()
            ->with(TransferenciaBem::PARA_EXIBIR)
            ->where(fn ($consulta) => $consulta->where('empresa_id', $empresaId)->orWhere('destino_empresa_id', $empresaId))
            ->orderByDesc('data_transferencia')
            ->orderByDesc('id');

        if ($request->filled('filial_id')) {
            $filialId = $request->integer('filial_id');
            $query->where(fn ($consulta) => $consulta->where('filial_id', $filialId)->orWhere('destino_filial_id', $filialId));
        }

        if ($request->filled('bem_patrimonial_id')) {
            $query->where('bem_patrimonial_id', $request->integer('bem_patrimonial_id'));
        }

        return TransferenciaBemResource::collection($query->paginate($request->integer('per_page', 15)));
    }

    /** Bens da empresa atual, empresas para onde a pessoa pode mandar e os lugares do destino. */
    public function opcoes(Request $request, OpcoesDeMovimentacaoQuery $opcoes): JsonResponse
    {
        $empresaId = (int) $request->attributes->get('empresa_id');
        $destinoId = $request->integer('destino_empresa_id') ?: $empresaId;
        $this->garantirPermissao($request, $destinoId, 'movimentacoes.criar');

        /** @var Usuario $usuario */
        $usuario = $request->user();

        return response()->json(['data' => [
            'bens' => $opcoes->bens($empresaId),
            'empresas' => $usuario->empresasAcessiveis()
                ->filter(fn (Empresa $empresa) => $usuario->temAlgumaPermissao(['movimentacoes.criar'], $empresa->id))
                ->map(fn (Empresa $empresa) => ['id' => $empresa->id, 'nome' => $empresa->nome_fantasia])
                ->values(),
            'destino' => [
                'empresa_id' => $destinoId,
                'locais' => $opcoes->locais($destinoId),
                'responsaveis' => $opcoes->responsaveis($destinoId),
            ],
        ]]);
    }

    public function mover(MoverBensRequest $request): JsonResponse
    {
        $dados = $request->validated();
        $this->garantirPermissao($request, (int) $dados['destino_empresa_id'], 'movimentacoes.criar');
        $transferencias = $this->bemMovimentacaoService->mover((int) $request->attributes->get('empresa_id'), $dados);
        $transferencias->load(TransferenciaBem::PARA_EXIBIR);

        return TransferenciaBemResource::collection($transferencias)->response()->setStatusCode(201);
    }

    public function store(StoreTransferenciaBemRequest $request): TransferenciaBemResource
    {
        $transferencia = $this->bemMovimentacaoService->registrarTransferencia($request->validated());

        return new TransferenciaBemResource($transferencia);
    }

    public function show(TransferenciaBem $transferenciaBem): TransferenciaBemResource
    {
        $this->garantirQueParticipa($transferenciaBem);

        return new TransferenciaBemResource($transferenciaBem->load(TransferenciaBem::PARA_EXIBIR));
    }

    public function update(
        UpdateTransferenciaBemRequest $request,
        TransferenciaBem $transferenciaBem
    ): TransferenciaBemResource {
        $this->empresaContext()->garantirModelDaEmpresa($transferenciaBem);
        $transferencia = $this->bemMovimentacaoService->atualizarTransferencia(
            $transferenciaBem,
            $request->validated(),
        );

        return new TransferenciaBemResource($transferencia);
    }

    public function destroy(Request $request, TransferenciaBem $transferenciaBem): JsonResponse
    {
        $this->garantirQueParticipa($transferenciaBem);
        $this->garantirPermissao($request, (int) $transferenciaBem->empresa_id, 'movimentacoes.excluir');
        $this->garantirPermissao($request, (int) $transferenciaBem->destino_empresa_id, 'movimentacoes.excluir');
        $this->bemMovimentacaoService->removerTransferencia($transferenciaBem);

        return response()->json(['message' => 'Transferencia removida com sucesso.']);
    }

    private function garantirQueParticipa(TransferenciaBem $transferencia): void
    {
        $empresaId = $this->empresaContext()->getEmpresaAtual();

        if (! in_array($empresaId, [(int) $transferencia->empresa_id, (int) $transferencia->destino_empresa_id], true)) {
            throw (new ModelNotFoundException())->setModel(TransferenciaBem::class, [$transferencia->id]);
        }
    }

    /** O bem entra no patrimonio da outra empresa: a pessoa precisa poder mexer la tambem. */
    private function garantirPermissao(Request $request, int $empresaId, string $permissao): void
    {
        $usuario = $request->user();

        abort_unless(
            $usuario->pertenceAEmpresa($empresaId) && $usuario->temAlgumaPermissao([$permissao], $empresaId),
            403,
            'Você não tem permissão para movimentar bens nas duas empresas. Fale com o administrador.',
        );
    }
}
