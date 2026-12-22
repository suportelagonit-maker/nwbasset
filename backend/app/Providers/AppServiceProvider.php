<?php

namespace App\Providers;

use App\Domain\Administration\Models\Perfil;
use App\Domain\Administration\Models\Permissao;
use App\Domain\Administration\Policies\PerfilPolicy;
use App\Domain\Administration\Policies\PermissaoPolicy;
use App\Domain\Audit\Models\AuditoriaEvento;
use App\Domain\Audit\Policies\AuditoriaEventoPolicy;
use App\Domain\MultiCompany\Services\EmpresaContext;
use App\Domain\Notifications\Contracts\EnviadorPush;
use App\Domain\Notifications\Services\WebPushEnviador;
use App\Domain\Organization\Models\Empresa;
use App\Domain\Organization\Models\Filial;
use App\Domain\Organization\Policies\EmpresaPolicy;
use App\Domain\Organization\Policies\FilialPolicy;
use App\Domain\Auth\Models\Usuario;
use App\Domain\Auth\Policies\UsuarioPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use Laravel\Sanctum\Sanctum;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->singleton(EmpresaContext::class, static fn (): EmpresaContext => new EmpresaContext());

        // Entrega dos avisos push. E um contrato para os testes poderem
        // trocar por um remetente que nao sai para a internet.
        $this->app->singleton(EnviadorPush::class, WebPushEnviador::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        Gate::policy(Empresa::class, EmpresaPolicy::class);
        Gate::policy(Filial::class, FilialPolicy::class);
        Gate::policy(Usuario::class, UsuarioPolicy::class);
        Gate::policy(Perfil::class, PerfilPolicy::class);
        Gate::policy(Permissao::class, PermissaoPolicy::class);
        Gate::policy(AuditoriaEvento::class, AuditoriaEventoPolicy::class);

        // Usuario inativado perde o acesso na hora, e nao so quando o token vence.
        Sanctum::authenticateAccessTokensUsing(
            static function ($token, bool $valido): bool {
                $usuario = $token->tokenable;

                if (! $valido || ! ($usuario?->ativo ?? false)) {
                    return false;
                }

                // "Ver como": daqui em diante a requisicao inteira responde
                // pelas permissoes do perfil simulado.
                if ($usuario instanceof Usuario && $token->ver_como && $token->ver_como_empresa_id) {
                    $usuario->simularPerfil((string) $token->ver_como, (int) $token->ver_como_empresa_id);
                }

                return true;
            },
        );

        // Freio contra força bruta no login: por IP e por par e-mail+IP.
        // O CAPTCHA continua sendo a primeira barreira; isto cobre o caso de
        // ele estar desligado ou ser contornado.
        RateLimiter::for('login', static fn (Request $request): array => [
            Limit::perMinute(20)->by('login-ip:'.$request->ip()),
            Limit::perMinute(5)->by('login-conta:'.strtolower((string) $request->input('email')).'|'.$request->ip()),
        ]);

        // Consulta publica de plaqueta: anonima e com codigos sequenciais.
        // O limite por IP evita a raspagem do inventario inteiro de fora.
        RateLimiter::for('assinatura-termo', static fn (Request $request): Limit => Limit::perMinute(30)->by('termo:'.$request->ip()));
        RateLimiter::for('consulta-publica', static fn (Request $request): Limit => Limit::perMinute(20)->by('consulta:'.$request->ip()));
    }
}
