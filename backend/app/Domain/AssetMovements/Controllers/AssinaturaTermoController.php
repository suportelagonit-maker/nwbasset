<?php

namespace App\Domain\AssetMovements\Controllers;

use App\Domain\AssetMovements\Models\TermoEntrega;
use App\Domain\AssetMovements\Services\AssinaturaTermoService;
use App\Domain\Organization\Models\Empresa;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/** Pagina publica de assinatura: sem o link e o CPF, so aparece o primeiro nome. */
class AssinaturaTermoController extends Controller
{
    public function __construct(private readonly AssinaturaTermoService $assinaturas)
    {
    }

    public function show(string $codigo): JsonResponse
    {
        $termo = $this->assinaturas->localizar($codigo);

        return $this->responder([
            'numero' => $termo->numero,
            'empresa' => $termo->dados['empresa']['fantasia'] ?? $termo->dados['empresa']['nome'],
            'primeiro_nome' => Str::before(trim($termo->dados['responsavel']['nome']), ' '),
            'assinado' => $termo->status !== TermoEntrega::EMITIDO,
        ]);
    }

    public function abrir(Request $request, string $codigo): JsonResponse
    {
        $termo = $this->assinaturas->localizar($codigo);
        $this->assinaturas->conferirCpf($termo, $this->cpf($request));

        return $this->responder($this->documento($termo));
    }

    public function assinar(Request $request, string $codigo): JsonResponse
    {
        $termo = $this->assinaturas->localizar($codigo);
        $cpf = $this->assinaturas->conferirCpf($termo, $this->cpf($request));
        $dados = $request->validate([
            'aceite' => ['accepted'],
            'assinatura' => ['required', 'string', 'max:600000'],
        ], ['aceite.*' => 'Marque que leu e concorda com o termo.', 'assinatura.*' => 'Assine no quadro antes de concluir.']);

        return $this->responder($this->documento($this->assinaturas->assinar($termo, $cpf, $dados['assinatura'], $request)));
    }

    private function cpf(Request $request): string
    {
        return $request->validate(['cpf' => ['required', 'string', 'max:20']], ['cpf.*' => 'Digite o seu CPF.'])['cpf'];
    }

    /** @return array<string, mixed> */
    private function documento(TermoEntrega $termo): array
    {
        return app(TermoEntregaController::class)->detalhe($termo) + [
            'logo_url' => Empresa::query()->find($termo->empresa_id)?->logo_url,
            'declaracao' => AssinaturaTermoService::DECLARACAO,
        ];
    }

    /** @param array<string, mixed> $dados */
    private function responder(array $dados): JsonResponse
    {
        return response()->json(['data' => $dados])->header('Cache-Control', 'no-store')->header('X-Robots-Tag', 'noindex');
    }
}
