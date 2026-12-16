<?php

namespace App\Domain\Auth\Controllers;

use App\Domain\Audit\Enums\AuditoriaEventoEnum;
use App\Domain\Audit\Services\AuditLogger;
use App\Domain\Auth\Enums\RoleEnum;
use App\Domain\Auth\Models\RolePermissao;
use App\Domain\Auth\Models\Usuario;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * "Ver como": usar o sistema exatamente como outro perfil usaria.
 *
 * A simulacao e aplicada na autenticacao (AppServiceProvider), entao toda
 * checagem de permissao do servidor passa a responder pelo perfil simulado.
 * So o super admin liga, e ela so tira acesso: nunca da mais do que ele tem.
 */
class VerComoController extends Controller
{
    public const PERFIS = [
        RoleEnum::ADMIN_EMPRESA,
        RoleEnum::GESTOR_PATRIMONIAL,
        RoleEnum::AUDITOR,
        RoleEnum::OPERADOR_INVENTARIO,
    ];

    public function show(Request $request): JsonResponse
    {
        $usuario = $this->superAdmin($request);
        $permissoes = RolePermissao::query()->orderBy('permissao')->get()->groupBy('role');

        return response()->json(['data' => [
            'atual' => $usuario->perfilSimulado(),
            'perfis' => array_map(static fn (RoleEnum $perfil): array => [
                'perfil' => $perfil->value,
                'permissoes' => ($permissoes->get($perfil->value) ?? collect())->pluck('permissao')->all(),
            ], self::PERFIS),
        ]]);
    }

    public function entrar(Request $request, AuditLogger $auditLogger): JsonResponse
    {
        $usuario = $this->superAdmin($request);
        $dados = $request->validate([
            'perfil' => ['required', 'string', Rule::in(array_column(self::PERFIS, 'value'))],
            'empresa_id' => ['required', 'integer', 'exists:empresas,id'],
        ]);

        $this->gravar($usuario, $dados['perfil'], (int) $dados['empresa_id']);
        $auditLogger->log(
            usuario: $usuario,
            evento: AuditoriaEventoEnum::ATUALIZACAO->value,
            entidade: 'auth.ver_como',
            empresaId: (int) $dados['empresa_id'],
            dadosNovos: ['perfil' => $dados['perfil']],
            descricao: 'Passou a ver o sistema como '.$dados['perfil'].'.',
        );

        return response()->json(['data' => ['perfil' => $dados['perfil']]]);
    }

    public function sair(Request $request, AuditLogger $auditLogger): JsonResponse
    {
        $usuario = $this->superAdmin($request);
        $perfil = $usuario->perfilSimulado();

        if ($perfil !== null) {
            $empresaId = $usuario->empresaSimulada();
            $this->gravar($usuario, null, null);
            $auditLogger->log(
                usuario: $usuario,
                evento: AuditoriaEventoEnum::ATUALIZACAO->value,
                entidade: 'auth.ver_como',
                empresaId: $empresaId,
                dadosAnteriores: ['perfil' => $perfil],
                descricao: 'Deixou de ver o sistema como '.$perfil.'.',
            );
        }

        return response()->json(['data' => ['perfil' => null]]);
    }

    private function superAdmin(Request $request): Usuario
    {
        $usuario = $request->user();
        abort_unless($usuario instanceof Usuario && $usuario->superAdminDeFato(), 403, 'O "Ver como" é exclusivo do super administrador.');

        return $usuario;
    }

    private function gravar(Usuario $usuario, ?string $perfil, ?int $empresaId): void
    {
        $token = $usuario->currentAccessToken();
        abort_unless($token instanceof PersonalAccessToken, 422, 'Esta sessão não permite o "Ver como". Saia e entre de novo.');
        $token->forceFill(['ver_como' => $perfil, 'ver_como_empresa_id' => $empresaId])->save();
    }
}
