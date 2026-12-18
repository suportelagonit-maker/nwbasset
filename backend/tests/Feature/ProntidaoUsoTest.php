<?php

namespace Tests\Feature;

use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Auth\Enums\RoleEnum;
use App\Domain\Auth\Models\Usuario;
use App\Domain\Depreciation\Models\MetodoDepreciacao;
use App\Domain\Inventory\Models\DivergenciaInventario;
use App\Domain\Inventory\Models\Inventario;
use App\Domain\Organization\Models\Departamento;
use App\Domain\Organization\Models\Empresa;
use App\Domain\Organization\Models\Filial;
use App\Domain\Organization\Models\Local;
use App\Domain\Organization\Models\Responsavel;
use App\Domain\Organization\Models\UnidadeAdministrativa;
use Database\Seeders\NwbAssetAuthSeeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** O que o sistema precisa garantir com os perfis padrão, empresas separadas e dados reais. */
class ProntidaoUsoTest extends TestCase
{
    /** @var array<string, mixed> */
    private array $a;

    /** @var array<string, mixed> */
    private array $b;

    protected function setUp(): void
    {
        parent::setUp();
        Artisan::call('migrate:fresh', ['--force' => true]);
        $this->seed(NwbAssetAuthSeeder::class);
        $this->a = $this->montarEmpresa('A');
        $this->b = $this->montarEmpresa('B');
    }

    public function test_operador_conta_finaliza_e_trata_com_o_perfil_padrao(): void
    {
        $this->entrar(RoleEnum::OPERADOR_INVENTARIO);
        $inventario = $this->inventario($this->a);

        $this->getJson('/api/v1/locais')->assertOk()->assertJsonCount(1, 'data');
        $this->getJson('/api/v1/responsaveis')->assertOk();
        $this->postJson("/api/v1/inventarios/{$inventario->id}/leituras", ['leituras' => [['codigo' => 'TOMBO-A']]])->assertOk();
        $this->postJson("/api/v1/inventarios/{$inventario->id}/finalizar")->assertOk();
        $this->postJson("/api/v1/inventarios/{$inventario->id}/finalizar")->assertStatus(422);
        $this->postJson('/api/v1/inventarios', [])->assertForbidden();
    }

    public function test_divergencia_fica_pendente_ate_ser_tratada_e_sobrevive_a_nova_conciliacao(): void
    {
        $this->entrar(RoleEnum::ADMIN_EMPRESA);
        $inventario = $this->inventario($this->a);
        $this->postJson("/api/v1/inventarios/{$inventario->id}/finalizar")->assertOk();

        $id = $this->getJson('/api/v1/divergencias')->assertOk()->json('data.0.id');
        $this->assertSame(1, $this->getJson('/api/v1/dashboard/patrimonio/resumo')->assertOk()->json('divergencias_abertas'));

        $this->postJson("/api/v1/divergencias/{$id}/tratar", [])->assertStatus(422);
        $this->postJson("/api/v1/divergencias/{$id}/tratar", ['tratativa' => 'Bem localizado na manutenção.'])
            ->assertOk()->assertJsonPath('data.situacao', 'TRATADA')->assertJsonPath('data.tratada_por_nome', 'ADMIN_EMPRESA');
        \Illuminate\Support\Facades\Cache::flush(); // o painel guarda o resumo por 10 s
        $this->assertSame(0, $this->getJson('/api/v1/dashboard/patrimonio/resumo')->json('divergencias_abertas'));

        $this->postJson('/api/v1/divergencias', [
            'inventario_id' => $inventario->id, 'bem_patrimonial_id' => $this->a['bem']->id,
            'tipo_divergencia' => 'SEM_TOMBO', 'descricao' => 'Etiqueta arrancada.',
        ])->assertSuccessful();

        $this->postJson('/api/v1/conciliacoes', ['inventario_id' => $inventario->id, 'data_conciliacao' => '2026-12-20'])->assertSuccessful();
        $this->assertSame(1, DivergenciaInventario::query()->where('situacao', 'TRATADA')->count());
        $this->assertSame(1, DivergenciaInventario::query()->where('origem', 'MANUAL')->count());

        $tratada = DivergenciaInventario::query()->where('situacao', 'TRATADA')->value('id');
        $this->postJson("/api/v1/divergencias/{$tratada}/reabrir")->assertOk()->assertJsonPath('data.situacao', 'PENDENTE');
        $this->getJson('/api/v1/relatorios/divergencias')->assertOk()->assertJsonPath('0.situacao', 'PENDENTE');
        $this->get('/api/v1/exportacoes/divergencias/pdf')->assertOk();
    }

    public function test_finalizar_pela_edicao_tambem_concilia(): void
    {
        $this->entrar(RoleEnum::ADMIN_EMPRESA);
        $inventario = $this->inventario($this->a);

        $this->putJson("/api/v1/inventarios/{$inventario->id}", ['status' => 'FINALIZADO'])->assertOk()->assertJsonPath('data.status', 'FINALIZADO');
        $this->assertSame(1, DivergenciaInventario::query()->count());
    }

    public function test_cadastro_de_outra_empresa_nao_e_lido_alterado_nem_excluido(): void
    {
        $this->entrar(RoleEnum::ADMIN_EMPRESA);

        foreach ([
            'locais' => $this->b['local'], 'departamentos' => $this->b['departamento'],
            'unidades-administrativas' => $this->b['unidade'], 'responsaveis' => $this->b['responsavel'],
            'bens' => $this->b['bem'],
        ] as $rota => $registro) {
            $this->getJson("/api/v1/{$rota}/{$registro->id}")->assertNotFound();
            $this->assertContains($this->putJson("/api/v1/{$rota}/{$registro->id}", ['nome' => 'Invadido', 'descricao' => 'Invadido'])->status(), [404, 422], $rota);
            $this->deleteJson("/api/v1/{$rota}/{$registro->id}")->assertNotFound();
            $this->assertNotNull($registro->fresh());
            $this->assertNotSame('Invadido', $registro->fresh()->nome);
        }

        $alheio = $this->inventario($this->b);
        $this->postJson('/api/v1/conciliacoes', ['inventario_id' => $alheio->id, 'data_conciliacao' => '2026-12-20'])->assertStatus(422);
        $this->postJson('/api/v1/divergencias', [
            'inventario_id' => $alheio->id, 'bem_patrimonial_id' => $this->b['bem']->id,
            'tipo_divergencia' => 'SEM_TOMBO', 'descricao' => 'x',
        ])->assertStatus(422);
        $this->assertSame('ABERTO', $alheio->fresh()->status);

        $metodo = $this->metodo();
        $this->deleteJson("/api/v1/metodos-depreciacao/{$metodo->id}")->assertForbidden();
    }

    public function test_excluir_estrutura_em_uso_nao_apaga_os_bens(): void
    {
        $this->entrar(RoleEnum::SUPER_ADMIN);

        foreach ([
            'locais' => $this->a['local'], 'departamentos' => $this->a['departamento'],
            'unidades-administrativas' => $this->a['unidade'], 'responsaveis' => $this->a['responsavel'],
            'empresas' => $this->a['empresa'],
        ] as $rota => $registro) {
            $resposta = $this->deleteJson("/api/v1/{$rota}/{$registro->id}")->assertStatus(409);
            $this->assertStringContainsString('bens (1)', $resposta->json('message'), $rota);
        }

        Filial::query()->create([...$this->a['filial']->only(['empresa_id', 'endereco', 'cidade', 'estado', 'status']), 'nome' => 'Outra', 'codigo' => 'FIL-X', 'cnpj' => '99999999999999']);
        $this->deleteJson("/api/v1/filiais/{$this->a['filial']->id}")->assertStatus(409);
        $this->assertNotNull($this->a['bem']->fresh());

        $vazio = $this->local($this->a, 'Vazio');
        $this->deleteJson("/api/v1/locais/{$vazio->id}")->assertOk();
    }

    public function test_bem_com_historia_sai_por_baixa_e_nao_por_exclusao(): void
    {
        $this->entrar(RoleEnum::ADMIN_EMPRESA);
        $inventario = $this->inventario($this->a);
        $this->postJson("/api/v1/inventarios/{$inventario->id}/finalizar")->assertOk();
        $this->deleteJson("/api/v1/bens/{$this->a['bem']->id}")->assertStatus(409);

        $inventario->delete();
        $this->deleteJson("/api/v1/bens/{$this->a['bem']->id}")->assertOk();
    }

    public function test_admin_da_empresa_cadastra_usuario_sem_senha_e_nao_mexe_no_super_admin(): void
    {
        $super = $this->usuario(RoleEnum::SUPER_ADMIN, 'super@teste.local');
        $admin = $this->entrar(RoleEnum::ADMIN_EMPRESA);

        $catalogo = $this->getJson('/api/v1/usuarios/catalogo-permissoes')->assertOk();
        $codigos = collect($catalogo->json('data.grupos'))->flatMap(fn ($g) => array_column($g['itens'], 'codigo'));
        $this->assertContains('inventarios.atualizar', $codigos);
        $this->assertNotContains('inventarios.excluir', $codigos);

        $novo = $this->postJson('/api/v1/usuarios', [
            'nome' => 'Nova pessoa', 'email' => 'Nova@Teste.local', 'role' => 'OPERADOR_INVENTARIO',
        ])->assertSuccessful()->assertJsonPath('data.email', 'nova@teste.local')->json('data.id');

        $this->postJson('/api/v1/usuarios', [
            'nome' => 'X', 'email' => 'x@teste.local', 'role' => 'AUDITOR', 'permissoes' => ['empresas.excluir'],
        ])->assertStatus(422);
        $this->putJson("/api/v1/usuarios/{$super->id}", ['nome' => 'Invadido'])->assertForbidden();
        $this->deleteJson("/api/v1/usuarios/{$admin->id}")->assertStatus(403);
        $this->putJson("/api/v1/usuarios/{$admin->id}", ['nome' => 'Admin novo', 'role' => 'ADMIN_EMPRESA'])->assertOk();

        // Pessoa que tambem trabalha em outra empresa continua editavel aqui,
        // e nao muda de empresa principal por isso.
        $pessoa = Usuario::query()->findOrFail($novo);
        $pessoa->update(['empresa_id' => $this->b['empresa']->id]);
        $this->putJson("/api/v1/usuarios/{$novo}", ['nome' => 'Renomeada'])->assertOk();
        $this->assertSame($this->b['empresa']->id, (int) $pessoa->fresh()->empresa_id);
    }

    public function test_usuario_inativado_perde_o_acesso_na_hora(): void
    {
        $usuario = $this->usuario(RoleEnum::AUDITOR, 'auditor@teste.local');
        $token = $usuario->createToken('nwbasset-nwbid')->plainTextToken;

        $this->withToken($token)->getJson('/api/v1/auth/me')->assertOk();
        $this->app['auth']->forgetGuards();
        $usuario->update(['ativo' => false]);
        $this->withToken($token)->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_entrar_em_outro_aparelho_nao_derruba_a_sessao_anterior(): void
    {
        $usuario = $this->usuario(RoleEnum::AUDITOR, 'auditor@teste.local');
        $servico = app(\App\Domain\Auth\Services\AuthService::class);
        $servico->gerarToken($usuario, 'nwbasset-nwbid');
        $servico->gerarToken($usuario, 'nwbasset-nwbid');
        $this->assertSame(2, $usuario->tokens()->count());

        DB::table('personal_access_tokens')->update(['created_at' => now()->subDays(2)]);
        $servico->gerarToken($usuario, 'nwbasset-nwbid');
        $this->assertSame(1, $usuario->tokens()->count());
    }

    public function test_leitura_com_local_apagado_nao_trava_a_fila(): void
    {
        $this->entrar(RoleEnum::OPERADOR_INVENTARIO);
        $inventario = $this->inventario($this->a);

        $this->postJson("/api/v1/inventarios/{$inventario->id}/leituras", ['leituras' => [
            ['codigo' => 'TOMBO-A', 'local_id' => 99999, 'responsavel_id' => $this->b['responsavel']->id],
        ]])->assertOk()->assertJsonPath('data.leituras.0.resultado', 'CONTADO');
    }

    public function test_mes_em_andamento_nao_pode_ser_fechado(): void
    {
        $this->entrar(RoleEnum::ADMIN_EMPRESA);
        $this->metodo();
        $this->postJson('/api/v1/depreciacao/fechar', ['competencia' => now()->startOfMonth()->toDateString()])->assertStatus(422);
        $this->postJson('/api/v1/depreciacao/fechar', ['competencia' => now()->startOfMonth()->subMonth()->toDateString()])->assertOk();
    }

    /** Cada perfil abre as telas que o menu oferece a ele, sem erro de servidor. */
    public function test_perfis_padrao_abrem_as_listas_sem_erro(): void
    {
        $rotas = [
            'bens' => ['bens', 'plaquetas', 'unidades-administrativas', 'departamentos', 'locais', 'responsaveis', 'tipos-produtos'],
            'movimentacoes' => ['transferencias-bens', 'baixas-bens', 'historico-localizacao-bens', 'responsabilidade-bens'],
            'inventarios' => ['inventarios', 'conciliacoes', 'divergencias'],
            'depreciacoes' => ['regras-depreciacao', 'metodos-depreciacao', 'depreciacoes', 'tipos-bens-patrimoniais', 'depreciacao/fechamentos'],
            'relatorios' => ['relatorios/bens-por-local', 'relatorios/bens-por-responsavel', 'relatorios/depreciacao', 'relatorios/inventario', 'relatorios/divergencias', 'auditorias'],
            'dashboard' => ['dashboard/patrimonio/overview', 'dashboard/patrimonio/evolucao-patrimonio'],
            'auditoria' => ['trilha-auditoria'], 'filiais' => ['filiais'], 'usuarios' => ['usuarios'], 'permissoes' => ['roles-permissoes'],
        ];

        foreach (RoleEnum::cases() as $perfil) {
            $usuario = $this->entrar($perfil);
            $permissoes = app(\App\Domain\Auth\Services\AuthService::class)->listarPermissoes($usuario, $this->a['empresa']->id);

            foreach ($rotas as $modulo => $lista) {
                $esperado = in_array('*', $permissoes, true) || in_array($modulo.'.visualizar', $permissoes, true) ? 200 : 403;

                foreach ($lista as $rota) {
                    $this->assertSame($esperado, $this->getJson('/api/v1/'.$rota)->status(), $perfil->value.' em '.$rota);
                }
            }
        }
    }

    public function test_ver_como_aplica_as_permissoes_do_perfil_e_volta(): void
    {
        $super = $this->usuario(RoleEnum::SUPER_ADMIN, 'super@teste.local');
        $this->actingAsComTermo($super);
        $this->app['auth']->forgetGuards();
        $token = $super->createToken('nwbasset-nwbid')->plainTextToken;
        $a = $this->a['empresa']->id;
        $b = $this->b['empresa']->id;
        $chamar = function (string $metodo, string $rota, array $dados = [], ?int $empresa = null) use ($token, $a) {
            $this->app['auth']->forgetGuards();

            return $this->withToken($token)->withHeader('X-Empresa-Id', (string) ($empresa ?? $a))->json($metodo, '/api/v1/'.$rota, $dados);
        };

        $chamar('GET', 'usuarios')->assertOk();
        $chamar('GET', 'auth/ver-como')->assertOk()->assertJsonCount(4, 'data.perfis');
        $chamar('POST', 'auth/ver-como', ['perfil' => 'SUPER_ADMIN', 'empresa_id' => $a])->assertStatus(422);
        $chamar('POST', 'auth/ver-como', ['perfil' => 'OPERADOR_INVENTARIO', 'empresa_id' => $a])->assertOk();

        $chamar('GET', 'auth/me')->assertOk()->assertJsonPath('ver_como', 'OPERADOR_INVENTARIO')
            ->assertJsonPath('pode_ver_como', true)->assertJsonPath('data.is_super_admin', false)->assertJsonCount(1, 'data.empresas');
        $chamar('GET', 'bens')->assertOk();
        $chamar('GET', 'usuarios')->assertForbidden();
        $chamar('POST', 'bens')->assertForbidden();
        $chamar('GET', 'bens', [], $b)->assertForbidden();
        $chamar('DELETE', "empresas/{$b}")->assertForbidden();

        // Trocar de empresa sem sair da simulacao: continua presa a uma so.
        $this->assertContains($b, array_column($chamar('GET', 'auth/me')->json('empresas_ver_como'), 'id'));
        $chamar('POST', 'auth/ver-como', ['perfil' => 'OPERADOR_INVENTARIO', 'empresa_id' => $b])->assertOk();
        $chamar('GET', 'bens', [], $b)->assertOk();
        $chamar('GET', 'bens')->assertForbidden();

        // Vale so nesta sessao.
        $outro = $super->createToken('outro')->plainTextToken;
        $this->app['auth']->forgetGuards();
        $this->withToken($outro)->getJson('/api/v1/usuarios')->assertOk();

        $chamar('DELETE', 'auth/ver-como')->assertOk();
        $chamar('GET', 'usuarios')->assertOk();
        $this->assertSame(3, DB::table('auditoria_eventos')->where('entidade_tipo', 'auth.ver_como')->count());
        $this->assertSame('SUPER_ADMIN', $super->fresh()->role);
    }

    public function test_empresa_nova_ja_tem_produtos_ligados_aos_tipos_de_bem(): void
    {
        $this->entrar(RoleEnum::GESTOR_PATRIMONIAL);
        // O cadastro do bem pode pedir os produtos antes dos tipos.
        $produtos = collect($this->getJson('/api/v1/tipos-produtos')->assertOk()->json('data'));
        $tipos = collect($this->getJson('/api/v1/tipos-bens-patrimoniais')->assertOk()->json('data'));

        $this->assertSame(0, $produtos->whereNull('tipo_bem_id')->count());
        $this->assertSame($tipos->firstWhere('nome', 'Informatica')['id'] ?? $tipos->firstWhere('nome', 'Informática')['id'], $produtos->firstWhere('nome', 'Notebook')['tipo_bem_id']);

        DB::table('tipos_produtos')->update(['tipo_bem_id' => null]);
        $this->assertSame(0, collect($this->getJson('/api/v1/tipos-produtos')->json('data'))->whereNull('tipo_bem_id')->count());
        $this->assertSame($tipos->count(), collect($this->getJson('/api/v1/tipos-bens-patrimoniais')->json('data'))->count());
    }

    public function test_mesmo_numero_em_duas_empresas_nao_troca_a_etiqueta(): void
    {
        $ids = [];
        foreach ([$this->a, $this->b] as $e) {
            $ids[] = \App\Domain\AssetRegistry\Models\PlaquetaPatrimonial::query()->create([
                'empresa_id' => $e['empresa']->id, 'filial_id' => $e['filial']->id, 'bem_patrimonial_id' => $e['bem']->id,
                'codigo_plaqueta' => '0001', 'numero_plaqueta' => '0001', 'codigo_barras_conteudo' => '0001',
                'link_consulta' => 'x', 'qr_code_conteudo' => 'x', 'status' => 'VINCULADA', 'data_geracao' => '2026-01-01',
            ])->id;
        }

        $this->getJson('/api/v1/public/plaquetas/lookup?codigo=0001')->assertStatus(409);
        $this->getJson('/api/v1/public/plaquetas/lookup?codigo=0001&empresa='.$this->b['empresa']->id)->assertOk()->assertJsonPath('data.bem.descricao', 'Bem B');

        $this->entrar(RoleEnum::OPERADOR_INVENTARIO);
        $this->getJson('/api/v1/plaquetas?ids='.implode(',', $ids))->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $ids[0]);
        $this->getJson('/api/v1/bens/por-etiqueta?codigo=0001')->assertOk()->assertJsonPath('data.descricao', 'Bem A');
    }

    public function test_empresa_nova_deprecia_pela_regra_padrao_mesmo_com_acento(): void
    {
        $this->entrar(RoleEnum::GESTOR_PATRIMONIAL);
        $this->metodo();
        $this->getJson('/api/v1/tipos-bens-patrimoniais')->assertOk();
        $this->getJson('/api/v1/regras-depreciacao?per_page=500')->assertOk();
        $resolver = app(\App\Domain\Depreciation\Services\RegraDepreciacaoEfetivaResolverService::class);

        foreach (['Informática' => 5, 'Informatica' => 5, 'Mobiliário' => 10, 'Veículos' => 5] as $categoria => $anos) {
            $this->a['bem']->update(['categoria' => $categoria]);
            $regra = $resolver->resolverRegraEfetivaParaBem($this->a['bem']->fresh());
            $this->assertSame('regra_padrao', $regra['origem_da_regra'], $categoria);
            $this->assertSame($anos, (int) $regra['vida_util_anos'], $categoria);
        }
    }

    public function test_doacao_recebida_soma_no_patrimonio_sem_ser_gasto(): void
    {
        $this->entrar(RoleEnum::GESTOR_PATRIMONIAL);
        $this->getJson('/api/v1/tipos-bens-patrimoniais')->assertOk();
        $dados = $this->a['bem']->only(['filial_id', 'unidade_administrativa_id', 'departamento_id', 'local_id', 'responsavel_id']);
        $categoria = DB::table('tipos_bens_patrimoniais')->where('empresa_id', $this->a['empresa']->id)->where('nome', 'like', 'Inform%')->value('nome');
        $base = [...$dados, 'categoria' => $categoria, 'descricao' => 'Projetor', 'data_aquisicao' => '2026-12-01', 'valor_aquisicao' => 2500];

        $this->postJson('/api/v1/bens', [...$base, 'numero_tombo' => '9001', 'forma_aquisicao' => 'DOACAO_RECEBIDA', 'doador' => 'Empresa Parceira'])
            ->assertSuccessful()->assertJsonPath('data.forma_aquisicao', 'DOACAO_RECEBIDA')->assertJsonPath('data.doador', 'Empresa Parceira');
        $this->postJson('/api/v1/bens', [...$base, 'numero_tombo' => '9002'])->assertSuccessful()->assertJsonPath('data.forma_aquisicao', 'COMPRA');
        $this->postJson('/api/v1/bens', [...$base, 'numero_tombo' => '9003', 'forma_aquisicao' => 'OUTRA'])->assertStatus(422);

        // Outra moeda: o servidor faz a conta em reais, mesmo que a tela mande outro valor.
        $importado = $this->postJson('/api/v1/bens', [...$base, 'numero_tombo' => '9004', 'moeda' => 'USD', 'valor_moeda' => 1190.10, 'cotacao' => 5.4321, 'valor_aquisicao' => 1])
            ->assertSuccessful()->assertJsonPath('data.moeda', 'USD')->assertJsonPath('data.valor_aquisicao', '6464.74');
        $this->postJson('/api/v1/bens', [...$base, 'numero_tombo' => '9005', 'moeda' => 'USD', 'valor_moeda' => 10])->assertStatus(422)->assertJsonValidationErrors('cotacao');
        $this->putJson('/api/v1/bens/'.$importado->json('data.id'), ['moeda' => 'BRL', 'valor_aquisicao' => 1190.10])
            ->assertOk()->assertJsonPath('data.valor_aquisicao', '1190.10')->assertJsonPath('data.valor_moeda', null);
        DB::table('bens_patrimoniais')->where('id', $importado->json('data.id'))->delete();

        \Illuminate\Support\Facades\Cache::flush();
        $resumo = $this->getJson('/api/v1/dashboard/patrimonio/resumo')->assertOk();
        $this->assertEquals(6000, $resumo->json('valor_total_patrimonio'));
        $this->assertEquals(2500, $resumo->json('valor_doado'));
        $this->assertSame(1, $resumo->json('bens_doados'));
        $this->assertSame(1, collect($this->getJson('/api/v1/relatorios/origem')->assertOk()->json())->where('forma_aquisicao', 'DOACAO_RECEBIDA')->count());
    }

    public function test_salvar_de_novo_com_valor_vazio_nao_quebra(): void
    {
        $this->entrar(RoleEnum::GESTOR_PATRIMONIAL);
        $this->getJson('/api/v1/tipos-bens-patrimoniais')->assertOk();
        $categoria = DB::table('tipos_bens_patrimoniais')->where('empresa_id', $this->a['empresa']->id)->value('nome');
        $dados = [...$this->a['bem']->only(['empresa_id', 'filial_id', 'unidade_administrativa_id', 'departamento_id', 'local_id', 'responsavel_id']), 'numero_tombo' => '8001', 'descricao' => 'Teclado', 'categoria' => $categoria, 'valor_aquisicao' => null, 'valor_residual' => null, 'vida_util_anos' => null, 'estado_conservacao' => 'Novo'];
        $id = $this->postJson('/api/v1/bens', $dados)->assertSuccessful()->json('data.id');

        $this->putJson("/api/v1/bens/{$id}", [...$dados, 'estado_conservacao' => null])->assertOk()
            ->assertJsonPath('data.estado_conservacao', 'Novo');
        $this->assertEquals(0, DB::table('bens_patrimoniais')->where('id', $id)->value('valor_residual'));
    }

    public function test_duplicar_bem_copia_tudo_menos_etiqueta_e_serie(): void
    {
        \Illuminate\Support\Facades\Storage::fake('public');
        $this->entrar(RoleEnum::GESTOR_PATRIMONIAL);
        $empresaId = $this->a['empresa']->id;
        $bem = $this->a['bem'];
        $bem->update(['numero_serie' => 'SN-1', 'marca' => 'Dell', 'modelo' => 'X', 'forma_aquisicao' => 'DOACAO_RECEBIDA', 'doador' => 'Parceira', 'valor_aquisicao' => 2500]);
        $this->post("/api/v1/bens/{$bem->id}/imagens", ['imagens' => [\Illuminate\Http\UploadedFile::fake()->image('foto.jpg')]], ['Accept' => 'application/json'])->assertSuccessful();
        foreach (['7001', '7002', '7003'] as $n) {
            $this->postJson('/api/v1/plaquetas/estoque', ['empresa_id' => $empresaId, 'numero_plaqueta' => $n, 'codigo_barras_conteudo' => $n])->assertSuccessful();
        }
        $duplicar = fn (array $copias) => $this->postJson("/api/v1/bens/{$bem->id}/duplicar", ['copias' => $copias]);

        $r = $duplicar([['numero_tombo' => '7001', 'numero_serie' => 'SN-2'], ['numero_tombo' => '7002', 'numero_serie' => 'SN-3']])->assertCreated();
        $this->assertSame(['7001', '7002'], array_column($r->json('data'), 'numero_tombo'));
        $copia = \App\Domain\AssetRegistry\Models\BemPatrimonial::query()->where('numero_tombo', '7001')->with('imagens')->firstOrFail();
        $this->assertSame(['SN-2', 'Dell', 'DOACAO_RECEBIDA', 'Parceira', $bem->local_id], [$copia->numero_serie, $copia->marca, $copia->forma_aquisicao, $copia->doador, $copia->local_id]);
        $this->getJson('/api/v1/bens/por-etiqueta?codigo=7001')->assertOk()->assertJsonPath('data.numero_serie', 'SN-2');

        // Apagar a foto da copia nao apaga a do original.
        $original = $bem->imagens()->firstOrFail();
        $this->assertNotSame($original->caminho_arquivo, $copia->imagens[0]->caminho_arquivo);
        $copia->imagens[0]->delete();
        \Illuminate\Support\Facades\Storage::disk('public')->assertExists($original->caminho_arquivo);

        // Nada e criado pela metade.
        $total = \App\Domain\AssetRegistry\Models\BemPatrimonial::query()->count();
        $duplicar([['numero_tombo' => '7003', 'numero_serie' => 'SN-9'], ['numero_tombo' => '7001', 'numero_serie' => 'SN-8']])->assertStatus(422);
        $duplicar([['numero_tombo' => '7003', 'numero_serie' => 'sn-2']])->assertStatus(422);
        $duplicar([['numero_tombo' => '9999']])->assertStatus(422);
        $this->assertSame($total, \App\Domain\AssetRegistry\Models\BemPatrimonial::query()->count());
        $this->postJson('/api/v1/bens/'.$this->b['bem']->id.'/duplicar', ['copias' => [['numero_tombo' => '7003']]])->assertNotFound();

        $this->entrar(RoleEnum::AUDITOR);
        $duplicar([['numero_tombo' => '7003']])->assertForbidden();
    }

    public function test_so_super_admin_usa_o_ver_como(): void
    {
        $this->entrar(RoleEnum::ADMIN_EMPRESA);
        $this->getJson('/api/v1/auth/ver-como')->assertForbidden();
        $this->postJson('/api/v1/auth/ver-como', ['perfil' => 'AUDITOR', 'empresa_id' => $this->a['empresa']->id])->assertForbidden();
    }

    public function test_etiqueta_lida_abre_o_bem_da_empresa_ativa(): void
    {
        $this->entrar(RoleEnum::OPERADOR_INVENTARIO);
        $this->getJson('/api/v1/bens/por-etiqueta?codigo=TOMBO-A')->assertOk()->assertJsonPath('data.local', 'LocalA');
        $this->getJson('/api/v1/bens/por-etiqueta?codigo=TOMBO-B')->assertNotFound();
    }

    private function entrar(RoleEnum $perfil): Usuario
    {
        $usuario = $this->usuario($perfil, strtolower($perfil->value).'@teste.local');
        $this->actingAsComTermo($usuario);
        $this->withHeader('X-Empresa-Id', (string) $this->a['empresa']->id);

        return $usuario;
    }

    private function usuario(RoleEnum $perfil, string $email): Usuario
    {
        $usuario = Usuario::query()->create([
            'empresa_id' => $this->a['empresa']->id, 'nome' => $perfil->value, 'email' => $email,
            'password' => 'secret123', 'role' => $perfil->value, 'ativo' => true,
        ]);
        $usuario->empresas()->attach($this->a['empresa']->id, ['perfil' => $perfil->value, 'created_at' => now()]);

        return $usuario;
    }

    private function inventario(array $e): Inventario
    {
        return app(\App\Domain\Inventory\Services\InventarioService::class)->criarInventario([
            'empresa_id' => $e['empresa']->id, 'filial_id' => $e['filial']->id, 'nome' => 'Inventario', 'data_inicio' => '2026-12-01',
        ]);
    }

    private function metodo(): MetodoDepreciacao
    {
        return MetodoDepreciacao::query()->firstOrCreate(['codigo' => 'LINHA_RETA'], ['nome' => 'Linha reta', 'descricao' => 'Linear']);
    }

    private function local(array $e, string $nome): Local
    {
        return Local::query()->create([
            'empresa_id' => $e['empresa']->id, 'filial_id' => $e['filial']->id, 'unidade_administrativa_id' => $e['unidade']->id,
            'departamento_id' => $e['departamento']->id, 'nome' => $nome, 'codigo' => 'LOC-'.$nome, 'status' => 'ativo',
        ]);
    }

    /** @return array<string, mixed> */
    private function montarEmpresa(string $s): array
    {
        $n = ord($s);
        $e = [];
        $e['empresa'] = Empresa::query()->create(['razao_social' => "Empresa $s", 'nome_fantasia' => "Empresa $s", 'cnpj' => str_pad((string) $n, 14, '0', STR_PAD_LEFT), 'inscricao_estadual' => "IE$s", 'email' => strtolower($s).'@teste.local', 'telefone' => '11999999999', 'status' => 'ativo']);
        $base = ['empresa_id' => $e['empresa']->id, 'status' => 'ativo'];
        $e['filial'] = Filial::query()->create([...$base, 'nome' => "Filial $s", 'codigo' => "FIL-$s", 'cnpj' => str_pad((string) $n, 14, '1', STR_PAD_LEFT), 'endereco' => 'Rua 1', 'cidade' => 'Sao Paulo', 'estado' => 'SP']);
        $base['filial_id'] = $e['filial']->id;
        $e['unidade'] = UnidadeAdministrativa::query()->create([...$base, 'nome' => "Unidade $s", 'codigo' => "UNI-$s", 'descricao' => 'u']);
        $base['unidade_administrativa_id'] = $e['unidade']->id;
        $e['departamento'] = Departamento::query()->create([...$base, 'nome' => "Dep $s", 'codigo' => "DEP-$s", 'descricao' => 'd']);
        $e['local'] = $this->local($e, "Local$s");
        $e['responsavel'] = Responsavel::query()->create(['empresa_id' => $e['empresa']->id, 'filial_id' => $e['filial']->id, 'departamento_id' => $e['departamento']->id, 'nome' => "Pessoa $s", 'matricula' => "M-$s", 'cpf' => str_pad((string) $n, 11, '0', STR_PAD_LEFT), 'email' => "p$s@teste.local", 'telefone' => '11999999999', 'status' => 'ativo']);
        $e['bem'] = BemPatrimonial::query()->create([
            'empresa_id' => $e['empresa']->id, 'filial_id' => $e['filial']->id, 'unidade_administrativa_id' => $e['unidade']->id,
            'departamento_id' => $e['departamento']->id, 'local_id' => $e['local']->id, 'responsavel_id' => $e['responsavel']->id,
            'numero_tombo' => "TOMBO-$s", 'descricao' => "Bem $s", 'categoria' => 'Informatica', 'data_aquisicao' => '2026-01-10',
            'valor_aquisicao' => 1000, 'valor_residual' => 0, 'vida_util_anos' => 5, 'status_bem' => 'ativo', 'estado_conservacao' => 'bom',
        ]);

        return $e;
    }
}
