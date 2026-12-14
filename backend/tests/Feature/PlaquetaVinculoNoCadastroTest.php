<?php

namespace Tests\Feature;

use App\Domain\AssetRegistry\Models\PlaquetaPatrimonial;
use App\Domain\AssetRegistry\Services\PlaquetaPatrimonialService;
use App\Domain\Auth\Enums\RoleEnum;
use App\Domain\Auth\Models\RolePermissao;
use App\Domain\Auth\Models\Usuario;
use App\Domain\Depreciation\Models\TipoBemPatrimonial;
use App\Domain\Organization\Models\Departamento;
use App\Domain\Organization\Models\Empresa;
use App\Domain\Organization\Models\Filial;
use App\Domain\Organization\Models\Local;
use App\Domain\Organization\Models\UnidadeAdministrativa;
use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

/**
 * O fluxo real: a grafica entrega as etiquetas, elas entram EM_ESTOQUE e,
 * ao cadastrar o bem, a pessoa escolhe a plaqueta disponivel. O bem precisa
 * sair do cadastro com a plaqueta VINCULADA — antes ela ficava em estoque,
 * sem bem, e a etiqueta nao abria nada.
 */
class PlaquetaVinculoNoCadastroTest extends TestCase
{
    private Empresa $empresa;

    private array $estrutura;

    protected function setUp(): void
    {
        parent::setUp();
        Artisan::call('migrate:fresh', ['--force' => true]);

        $this->empresa = Empresa::query()->create([
            'razao_social' => 'Empresa Teste LTDA', 'nome_fantasia' => 'Empresa Teste',
            'cnpj' => str_pad('1', 14, '0', STR_PAD_LEFT), 'inscricao_estadual' => 'IE1',
            'email' => 'e@teste.local', 'telefone' => '11999999999', 'status' => 'ativo',
        ]);
        $filial = Filial::query()->create([
            'empresa_id' => $this->empresa->id, 'nome' => 'Matriz', 'codigo' => 'FIL-1',
            'cnpj' => str_pad('2', 14, '0', STR_PAD_LEFT), 'endereco' => 'Rua 1',
            'cidade' => 'Sao Paulo', 'estado' => 'SP', 'status' => 'ativo',
        ]);
        $unidade = UnidadeAdministrativa::query()->create([
            'empresa_id' => $this->empresa->id, 'filial_id' => $filial->id,
            'nome' => 'Unidade', 'codigo' => 'UNI-1', 'descricao' => 'u', 'status' => 'ativo',
        ]);
        $departamento = Departamento::query()->create([
            'empresa_id' => $this->empresa->id, 'filial_id' => $filial->id,
            'unidade_administrativa_id' => $unidade->id,
            'nome' => 'Dep', 'codigo' => 'DEP-1', 'descricao' => 'd', 'status' => 'ativo',
        ]);
        $local = Local::query()->create([
            'empresa_id' => $this->empresa->id, 'filial_id' => $filial->id,
            'unidade_administrativa_id' => $unidade->id, 'departamento_id' => $departamento->id,
            'nome' => 'Local', 'codigo' => 'LOC-1', 'endereco' => 'Rua', 'descricao' => 'l', 'status' => 'ativo',
        ]);
        TipoBemPatrimonial::query()->create(['empresa_id' => $this->empresa->id, 'nome' => 'Informatica']);

        $this->estrutura = [
            'empresa_id' => $this->empresa->id,
            'filial_id' => $filial->id,
            'unidade_administrativa_id' => $unidade->id,
            'departamento_id' => $departamento->id,
            'local_id' => $local->id,
        ];

        foreach (['bens.criar', 'bens.atualizar', 'bens.visualizar'] as $permissao) {
            RolePermissao::query()->firstOrCreate(['role' => RoleEnum::ADMIN_EMPRESA->value, 'permissao' => $permissao]);
        }
        $usuario = Usuario::query()->create([
            'empresa_id' => $this->empresa->id, 'nome' => 'Operador', 'email' => 'op@teste.local',
            'password' => 'secret123', 'role' => RoleEnum::ADMIN_EMPRESA->value, 'ativo' => true,
        ]);
        $usuario->empresas()->attach($this->empresa->id, ['perfil' => RoleEnum::ADMIN_EMPRESA->value, 'created_at' => now()]);
        $this->actingAsComTermo($usuario);
    }

    public function test_cadastrar_bem_com_a_plaqueta_disponivel_vincula_a_plaqueta(): void
    {
        $plaqueta = $this->plaquetaEmEstoque('9901', 'GRAF-9901');

        $resposta = $this->postBem(['numero_tombo' => '9901', 'descricao' => 'Impressora']);

        $resposta->assertCreated();
        $plaqueta->refresh();
        $this->assertSame((int) $resposta->json('data.id'), (int) $plaqueta->bem_patrimonial_id);
        $this->assertSame('VINCULADA', $plaqueta->status->value);
        $this->assertNotNull($plaqueta->data_aplicacao);
    }

    public function test_tombo_sem_plaqueta_correspondente_continua_cadastrando(): void
    {
        $this->postBem(['numero_tombo' => 'TOMBO-LIVRE', 'descricao' => 'Mesa'])->assertCreated();

        $this->assertSame(0, PlaquetaPatrimonial::query()->whereNotNull('bem_patrimonial_id')->count());
    }

    public function test_plaqueta_de_outro_bem_nao_e_roubada(): void
    {
        $plaqueta = $this->plaquetaEmEstoque('9902', 'GRAF-9902');
        $primeiro = $this->postBem(['numero_tombo' => '9902', 'descricao' => 'Primeiro'])->json('data.id');

        // Outro bem com o mesmo numero em outra empresa nao existe; aqui o
        // ponto e que a plaqueta ja vinculada nao muda de dono numa edicao.
        $segundo = $this->postBem(['numero_tombo' => 'OUTRO', 'descricao' => 'Segundo'])->json('data.id');
        $this->withHeader('X-Empresa-Id', (string) $this->empresa->id)
            ->putJson("/api/v1/bens/{$segundo}", [...$this->dadosBem(['numero_tombo' => 'OUTRO-2', 'descricao' => 'Segundo'])])
            ->assertOk();

        $this->assertSame((int) $primeiro, (int) $plaqueta->refresh()->bem_patrimonial_id);
    }

    public function test_link_da_etiqueta_usa_o_endereco_publico_e_nao_localhost(): void
    {
        config(['app.url' => 'https://nwbasset.exemplo.org', 'app.frontend_url' => null]);

        $link = app(PlaquetaPatrimonialService::class)->gerarLinkConsulta('GRAF-1');

        $this->assertSame('https://nwbasset.exemplo.org/patrimonio/consulta?codigo=GRAF-1', $link);
    }

    private function plaquetaEmEstoque(string $numero, string $codigoBarras): PlaquetaPatrimonial
    {
        return app(PlaquetaPatrimonialService::class)->criarOuAtualizarPlaquetaEmEstoque([
            'empresa_id' => $this->empresa->id,
            'numero_plaqueta' => $numero,
            'codigo_barras_conteudo' => $codigoBarras,
        ]);
    }

    private function postBem(array $dados)
    {
        return $this->withHeader('X-Empresa-Id', (string) $this->empresa->id)
            ->postJson('/api/v1/bens', $this->dadosBem($dados));
    }

    private function dadosBem(array $dados): array
    {
        return [
            ...$this->estrutura,
            'categoria' => 'Informatica',
            'data_aquisicao' => '2026-12-01',
            'valor_aquisicao' => 1500,
            ...$dados,
        ];
    }
}
