<?php

namespace App\Domain\Auth\Requests;

use App\Domain\Auth\Enums\RoleEnum;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateUsuarioRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    public function rules(): array
    {
        $usuarioId = $this->route('usuario')?->id;

        return [
            'nome' => ['sometimes', 'required', 'string', 'max:180'],
            'email' => ['sometimes', 'required', 'email', 'max:255', Rule::unique('usuarios', 'email')->ignore($usuarioId)],
            'password' => ['nullable', 'string', 'min:8'],
            'role' => ['sometimes', 'required', 'string', Rule::in($this->allowedRoles())],
            'ativo' => ['sometimes', 'boolean'],
            'permissoes' => ['nullable', 'array'],
            'permissoes.*' => ['string', 'max:120', Rule::in($this->permissoesConcediveis())],
        ];
    }

    protected function prepareForValidation(): void
    {
        if (is_string($this->input('email'))) {
            $this->merge(['email' => mb_strtolower(trim($this->input('email')))]);
        }
    }

    /** Ninguem concede o que nao tem. O que a pessoa ja possuia pode ser mantido. */
    private function permissoesConcediveis(): array
    {
        $catalogo = array_column(app(\App\Domain\Administration\Services\PermissionCatalogService::class)->definitions(), 'codigo');
        $ator = $this->user();

        if ($ator?->isSuperAdmin()) {
            return $catalogo;
        }

        $empresaId = (int) $this->attributes->get('empresa_id');
        $auth = app(\App\Domain\Auth\Services\AuthService::class);
        $alvo = $this->route('usuario');

        return array_values(array_unique([
            ...array_intersect($catalogo, $auth->listarPermissoes($ator, $empresaId)),
            ...($alvo ? $auth->listarPermissoes($alvo, $empresaId) : []),
        ]));
    }

    private function allowedRoles(): array
    {
        $usuario = $this->user();

        if ($usuario && method_exists($usuario, 'isSuperAdmin') && $usuario->isSuperAdmin()) {
            return RoleEnum::values();
        }

        $perfilAtual = $this->route('usuario')?->roleForEmpresa((int) $this->attributes->get('empresa_id'));

        // Manter o perfil que a pessoa ja tem nao e promove-la.
        return array_values(array_unique(array_filter([
            RoleEnum::GESTOR_PATRIMONIAL->value,
            RoleEnum::AUDITOR->value,
            RoleEnum::OPERADOR_INVENTARIO->value,
            $perfilAtual,
        ])));
    }
}
