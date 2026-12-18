<?php

namespace App\Domain\AssetRegistry\Controllers;

use App\Domain\AssetRegistry\Services\PlaquetaPatrimonialService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PublicPlaquetaLookupController extends Controller
{
    public function __construct(private readonly PlaquetaPatrimonialService $plaquetaPatrimonialService)
    {
    }

    public function show(Request $request): JsonResponse
    {
        $codigo = (string) $request->query('codigo', '');
        $empresaId = $request->integer('empresa') ?: null;

        // Cada empresa tem a sua 0001. Sem saber de qual se trata, mostrar a
        // primeira seria mostrar o bem errado.
        if ($empresaId === null && $this->plaquetaPatrimonialService->codigoRepetidoEntreEmpresas($codigo)) {
            return response()->json([
                'message' => 'Este número existe em mais de uma empresa. Entre no sistema para consultar o bem.',
            ], 409);
        }

        $plaqueta = $this->plaquetaPatrimonialService->localizarPorCodigo($codigo, $empresaId);

        if ($plaqueta === null || $plaqueta->bemPatrimonial === null) {
            return response()->json([
                'message' => 'Plaqueta não encontrada.',
            ], 404);
        }

        $bem = $plaqueta->bemPatrimonial;

        return response()->json([
            'data' => [
                'plaqueta' => [
                    'id' => $plaqueta->id,
                    'codigo_plaqueta' => $plaqueta->codigo_plaqueta,
                    'numero_plaqueta' => $plaqueta->numero_plaqueta,
                    'codigo_barras_conteudo' => $plaqueta->codigo_barras_conteudo,
                    'link_consulta' => $plaqueta->link_consulta,
                    'status' => $plaqueta->status?->value ?? $plaqueta->status,
                    'data_aplicacao' => $plaqueta->data_aplicacao,
                ],
                'bem' => [
                    'id' => $bem->id,
                    'numero_tombo' => $bem->numero_tombo,
                    'nome' => $bem->nome,
                    'descricao' => $bem->descricao,
                    'categoria' => $bem->categoria,
                    'marca' => $bem->marca,
                    'modelo' => $bem->modelo,
                    'status_bem' => $bem->status_bem,
                    'estado_conservacao' => $bem->estado_conservacao,
                ],
                'empresa' => [
                    'id' => $bem->empresa?->id,
                    'nome_fantasia' => $bem->empresa?->nome_fantasia,
                    'logo_url' => $bem->empresa?->logo_url,
                ],
                'filial' => [
                    'id' => $bem->filial?->id,
                    'nome' => $bem->filial?->nome,
                ],
                'local' => [
                    'id' => $bem->local?->id,
                    'nome' => $bem->local?->nome,
                ],
                // O responsavel NAO entra na consulta publica: nome e
                // matricula sao dados pessoais, e esta rota e anonima e com
                // codigos sequenciais (enumeravel). Expor isso permitiria
                // raspar os responsaveis de todos os bens de fora. Quem
                // precisa do responsavel usa a area autenticada.
            ],
        ]);
    }
}
