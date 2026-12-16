<?php

namespace App\Domain\Auth\Controllers;

use App\Domain\Auth\Actions\DefinirPerfilLiberadoAction;
use App\Domain\Auth\Enums\RoleEnum;
use App\Domain\Auth\Models\Usuario;
use App\Domain\Auth\Resources\UsuarioResource;
use App\Domain\Auth\Services\NwbAcessosService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Throwable;

/**
 * Quem o portal NWB System (Gestao de Acessos) liberou para o NWB Asset, e o
 * perfil de cada um aqui. O portal diz QUEM ENTRA; o perfil e decidido aqui.
 *
 * So super admin: a lista atravessa todas as empresas.
 */
class LiberadoNwbIdController extends Controller
{
    public function __construct(private readonly NwbAcessosService $acessos)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $this->exigirSuperAdmin($request);

        if (! $this->acessos->configurado()) {
            return response()->json(['data' => [], 'configurado' => false]);
        }

        $liberados = $this->buscarLiberados();

        $usuarios = Usuario::query()
            ->with('empresas')
            ->where(fn ($q) => $q
                ->whereIn('nwb_sub', array_column($liberados, 'sub'))
                ->orWhereIn('email', array_filter(array_column($liberados, 'email'))))
            ->get();

        return response()->json([
            'configurado' => true,
            'data' => array_map(function (array $pessoa) use ($usuarios): array {
                $usuario = $usuarios->firstWhere('nwb_sub', $pessoa['sub'])
                    ?? $usuarios->first(fn (Usuario $u) => $u->nwb_sub === null && $pessoa['email'] !== '' && mb_strtolower($u->email) === $pessoa['email']);

                return [
                    ...$pessoa,
                    'super_admin' => $pessoa['administra'] || (bool) $usuario?->superAdminDeFato(),
                    'perfis' => $usuario?->empresas->map(fn ($empresa) => [
                        'empresa_id' => $empresa->id,
                        'empresa' => $empresa->nome_fantasia,
                        'perfil' => $usuario->roleForEmpresa($empresa->id),
                    ])->values() ?? [],
                ];
            }, $liberados),
        ]);
    }

    public function store(Request $request, DefinirPerfilLiberadoAction $action): UsuarioResource
    {
        $this->exigirSuperAdmin($request);

        $dados = $request->validate([
            'sub' => ['required', 'uuid'],
            'empresa_destino_id' => ['required', 'integer', Rule::exists('empresas', 'id')],
            'role' => ['required', 'string', Rule::in(array_diff(RoleEnum::values(), [RoleEnum::SUPER_ADMIN->value]))],
        ]);

        // Nome e e-mail vem do Acessos, nunca do navegador.
        $pessoa = collect($this->buscarLiberados())->firstWhere('sub', $dados['sub']);
        abort_if($pessoa === null, 422, 'Essa pessoa não está liberada para o NWB Asset no portal. Libere a entrada primeiro.');
        abort_if($pessoa['administra'], 422, 'Essa pessoa administra o NWB Asset no portal e já tem acesso total.');

        return new UsuarioResource($action->execute($pessoa, (int) $dados['empresa_destino_id'], $dados['role'], $request->user()));
    }

    private function buscarLiberados(): array
    {
        try {
            return $this->acessos->liberados();
        } catch (Throwable $erro) {
            report($erro);
            abort(503, 'O portal não respondeu agora. Tente de novo em instantes.');
        }
    }

    private function exigirSuperAdmin(Request $request): void
    {
        abort_unless((bool) $request->user()?->isSuperAdmin(), 403, 'Somente um super administrador define o perfil de quem foi liberado no portal.');
    }
}
