<?php

namespace App\Domain\Auth\Actions;

use App\Domain\Audit\Enums\AuditoriaEventoEnum;
use App\Domain\Audit\Services\AuditLogger;
use App\Domain\Auth\Models\Usuario;
use App\Domain\Auth\Models\UsuarioPermissao;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Da a quem foi liberado no portal um perfil numa empresa. Cria a conta se ela
 * ainda nao existe e acrescenta a empresa se a pessoa ja usa o sistema em outra.
 */
class DefinirPerfilLiberadoAction
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    /** @param array{sub: string, nome: string, email: string} $pessoa */
    public function execute(array $pessoa, int $empresaId, string $perfil, Usuario $ator): Usuario
    {
        return DB::transaction(function () use ($pessoa, $empresaId, $perfil, $ator): Usuario {
            $usuario = Usuario::query()->where('nwb_sub', $pessoa['sub'])->first()
                ?? ($pessoa['email'] !== ''
                    ? Usuario::query()->whereNull('nwb_sub')->whereRaw('lower(email) = ?', [$pessoa['email']])->first()
                    : null);

            abort_if((bool) $usuario?->superAdminDeFato(), 422, 'Essa pessoa já é super administradora e tem acesso a tudo.');
            abort_if($usuario !== null && ! $usuario->ativo, 422, 'Esse usuário está inativo no NWB Asset. Reative o cadastro antes de definir o perfil.');
            abort_if($usuario === null && $pessoa['email'] === '', 422, 'Essa pessoa está sem e-mail no NWB ID. Complete o cadastro dela no portal.');
            abort_if(
                $usuario === null && Usuario::query()->whereRaw('lower(email) = ?', [$pessoa['email']])->exists(),
                422,
                'Já existe outra conta no NWB Asset com o e-mail dessa pessoa.',
            );

            $novo = $usuario === null;
            $anterior = $novo ? [] : $usuario->load('empresas')->toArray();
            $perfilAnterior = $novo ? null : $usuario->empresas()->where('empresas.id', $empresaId)->first()?->pivot?->perfil;

            $usuario ??= Usuario::query()->create([
                'empresa_id' => $empresaId,
                'nome' => mb_substr($pessoa['nome'] ?: $pessoa['email'], 0, 180),
                'email' => $pessoa['email'],
                'password' => Str::random(48),
                'role' => $perfil,
                'ativo' => true,
            ]);

            // A proxima entrada abre na empresa em que o perfil acabou de ser dado.
            $usuario->forceFill(['nwb_sub' => $pessoa['sub'], 'auth_origem' => 'NWB', 'empresa_id' => $empresaId])->save();

            $usuario->empresas()->syncWithoutDetaching([
                $empresaId => ['perfil' => $perfil, ...($perfilAnterior === null ? ['created_at' => now()] : [])],
            ]);

            // Perfil trocado vale com as permissoes padrao dele; o mesmo perfil preserva os ajustes.
            if ($perfilAnterior !== $perfil) {
                UsuarioPermissao::query()->where('usuario_id', $usuario->id)->where('empresa_id', $empresaId)->delete();
            }

            $this->auditLogger->log(
                usuario: $ator,
                evento: $novo ? AuditoriaEventoEnum::CRIACAO->value : AuditoriaEventoEnum::ATUALIZACAO->value,
                entidade: $usuario,
                empresaId: $empresaId,
                dadosAnteriores: $anterior,
                dadosNovos: ['email' => $usuario->email, 'perfil' => $perfil, 'origem' => 'PORTAL_NWB_SYSTEM', 'nwb_sub' => $pessoa['sub']],
                descricao: 'Perfil definido para pessoa liberada no portal NWB System.',
            );

            return $usuario->fresh(['empresa', 'empresas', 'permissoesDiretas']);
        });
    }
}
