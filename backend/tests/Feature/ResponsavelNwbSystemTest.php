<?php

namespace Tests\Feature;

use App\Domain\Auth\Enums\RoleEnum;
use App\Domain\Auth\Models\Usuario;
use App\Domain\Organization\Models\Departamento;
use App\Domain\Organization\Models\Empresa;
use App\Domain\Organization\Models\Filial;
use App\Domain\Organization\Models\Responsavel;
use App\Domain\Organization\Models\UnidadeAdministrativa;
use Database\Seeders\NwbAssetAuthSeeder;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** Responsavel buscado no cadastro do NWB System e cadastrado ao ser escolhido. */
class ResponsavelNwbSystemTest extends TestCase
{
    private const URL = '/api/v1/responsaveis/nwb-system';

    private const ANA = '11111111-1111-4111-8111-111111111111';

    private const CPF = '529.982.247-25';

    /** @var array<string, mixed> */
    private array $a;

    protected function setUp(): void
    {
        parent::setUp();
        Artisan::call('migrate:fresh', ['--force' => true]);
        $this->seed(NwbAssetAuthSeeder::class);
        Cache::flush();
        config([
            'nwbid.issuer' => 'https://nwbid.teste.local/realms/x',
            'nwbid.acessos' => ['url' => 'https://acessos.teste.local', 'client_id' => 'nwb-asset-api', 'client_secret' => 'x'],
        ]);
        $this->a = $this->empresa('A', 1);
        $this->entrar(RoleEnum::ADMIN_EMPRESA);
    }

    public function test_busca_e_cadastra_uma_vez_so(): void
    {
        $this->portal([$this->pessoa()]);

        $busca = $this->buscar('Ana Souza')->assertOk()->assertJsonPath('pessoas.0.nome', 'Ana Souza')->assertJsonPath('pessoas.0.com_cpf', false)->assertJsonPath('aviso', null);
        $this->assertSame([], $busca->json('cadastrados'));
        Http::assertSent(fn ($r) => str_contains($r->url(), '/servico/diretorio') && $r['emNomeDeSub'] === 'sub-quem' && $r['q'] === 'Ana Souza');

        $id = $this->escolher($this->a['d1'])->assertCreated()->assertJsonPath('data.nome', 'Ana Souza')->assertJsonPath('data.do_nwb_system', true)->json('data.id');

        // De novo, por outro departamento: e a mesma pessoa, sem duplicar.
        $this->escolher($this->a['d2'])->assertOk()->assertJsonPath('data.id', $id)->assertJsonPath('data.departamento_id', $this->a['d1']->id);
        $this->assertSame(1, Responsavel::query()->count());
        $this->buscar('Ana Souza')->assertJsonPath('cadastrados.0.id', $id)->assertJsonPath('pessoas', []);
    }

    public function test_busca_por_cpf_guarda_o_cpf_e_liga_quem_ja_existia(): void
    {
        $this->portal([$this->pessoa()]);
        $this->buscar(self::CPF)->assertJsonPath('pessoas.0.com_cpf', true)->assertJsonMissing([self::CPF]);
        $this->escolher($this->a['d1'])->assertCreated()->assertJsonPath('data.cpf', self::CPF);

        Responsavel::query()->sole()->update(['nwb_cadastro_id' => null, 'cpf' => '52998224725', 'nome' => 'Ana S.']);
        $this->buscar(self::CPF)->assertJsonPath('cadastrados.0.nome', 'Ana S.');
        $this->escolher($this->a['d2'])->assertOk()->assertJsonPath('data.nome', 'Ana S.');
        $this->assertSame(self::ANA, Responsavel::query()->sole()->nwb_cadastro_id);
    }

    public function test_cpf_vem_so_da_pessoa_escolhida(): void
    {
        $this->portal([$this->pessoa()], cpf: '52998224725');
        $this->buscar('Ana Souza')->assertJsonPath('pessoas.0.com_cpf', false)->assertJsonMissing(['52998224725']);
        Http::assertNotSent(fn ($r) => str_contains($r->url(), '/cpf'));
        $this->escolher($this->a['d1'])->assertCreated()->assertJsonPath('data.cpf', self::CPF);
        Http::assertSent(fn ($r) => str_contains($r->url(), '/servico/diretorio/'.self::ANA.'/cpf') && $r['emNomeDeSub'] === 'sub-quem');

        // Ja tem CPF: nao pergunta de novo.
        $this->escolher($this->a['d1'])->assertOk();
        $this->assertCount(1, Http::recorded(fn ($r) => str_contains($r->url(), '/cpf')));

        // A mesma pessoa, duas vezes no NWB System: continua uma so aqui.
        Responsavel::query()->sole()->update(['nwb_cadastro_id' => '33333333-3333-4333-8333-333333333333']);
        $this->escolher($this->a['d1'])->assertOk();
        $this->assertSame(1, Responsavel::query()->count());
    }

    public function test_sem_cpf_la_invalido_ou_fora_do_ar_cadastra_sem_cpf(): void
    {
        foreach ([[null, 200], ['11111111111', 200], [null, 503], [null, 403]] as [$cpf, $status]) {
            Http::swap(new \Illuminate\Http\Client\Factory);
            Responsavel::query()->delete();
            $this->portal([$this->pessoa()], cpf: $cpf, statusCpf: $status);
            $this->buscar('Ana Souza');
            $this->escolher($this->a['d1'])->assertCreated()->assertJsonPath('data.cpf', null);
        }
    }

    public function test_completa_quem_ja_era_responsavel_sem_trocar_o_que_esta_escrito(): void
    {
        $dados = fn (string $nome) => ['empresa_id' => $this->a['empresa']->id, 'filial_id' => $this->a['filial']->id, 'departamento_id' => $this->a['d1']->id, 'nome' => $nome, 'matricula' => $nome, 'status' => 'ativo'];
        $ana = Responsavel::query()->create(['telefone' => '(21) 90000-0000'] + $dados('Ana S.'));
        $url = "/api/v1/responsaveis/{$ana->id}/nwb-system";
        $this->portal([['telefone' => '(21) 987651234', 'email' => 'ana@teste.local'] + $this->pessoa()], cpf: '52998224725');

        $this->postJson($url)->assertStatus(422);
        $this->postJson($url, ['cadastro_id' => self::ANA])->assertStatus(422);
        $this->buscar('Ana Souza');
        $outro = Responsavel::query()->create(['cpf' => self::CPF] + $dados('Beto'));
        $this->assertStringContainsString('Beto', $this->postJson($url, ['cadastro_id' => self::ANA])->assertStatus(422)->json('message'));
        $outro->delete();
        $this->postJson($url, ['cadastro_id' => self::ANA])->assertOk()->assertJsonPath('data.cpf', self::CPF)
            ->assertJsonPath('data.nome', 'Ana S.')->assertJsonPath('data.telefone', '(21) 90000-0000')->assertJsonPath('data.email', 'ana@teste.local');

        // Ja ligado: basta um toque, sem buscar de novo.
        $ana->fresh()->update(['cpf' => null]);
        $this->postJson($url)->assertOk()->assertJsonPath('data.cpf', self::CPF);

        $b = $this->empresa('B', 2);
        $deFora = Responsavel::query()->create(['empresa_id' => $b['empresa']->id, 'filial_id' => $b['filial']->id, 'departamento_id' => $b['d1']->id] + $dados('Fora'));
        $this->assertContains($this->postJson("/api/v1/responsaveis/{$deFora->id}/nwb-system", ['cadastro_id' => self::ANA])->status(), [403, 404]);
        $this->entrar(RoleEnum::AUDITOR);
        $this->postJson($url)->assertForbidden();
    }

    public function test_busca_por_telefone_ou_email_guarda_o_que_foi_digitado(): void
    {
        $this->portal([$this->pessoa()]);
        $this->buscar('(21) 98765-1234')->assertOk();
        $this->escolher($this->a['d1'])->assertCreated()->assertJsonPath('data.telefone', '(21) 98765-1234')->assertJsonPath('data.cpf', null);
        $this->buscar('987651234')->assertJsonPath('cadastrados.0.nome', 'Ana Souza');

        Responsavel::query()->delete();
        $this->buscar('Ana@Teste.local');
        $this->escolher($this->a['d1'])->assertCreated()->assertJsonPath('data.email', 'ana@teste.local')->assertJsonPath('data.telefone', null);
    }

    public function test_mostra_e_guarda_o_telefone_e_o_email_do_nwb_system(): void
    {
        $this->portal([['telefone' => '(21) 987651234', 'email' => 'Ana.Souza@Teste.local'] + $this->pessoa()]);
        $this->buscar('Ana Souza')->assertJsonPath('pessoas.0.telefone', '(21) 98765-1234')->assertJsonPath('pessoas.0.email', 'ana.souza@teste.local')->assertJsonMissingPath('pessoas.0.cpf');
        $this->escolher($this->a['d1'])->assertCreated()->assertJsonPath('data.telefone', '(21) 98765-1234')->assertJsonPath('data.email', 'ana.souza@teste.local');
    }

    public function test_nome_todo_minusculo_ou_maiusculo_vira_nome_proprio(): void
    {
        foreach (['joão  da silva e souza' => 'João da Silva e Souza', 'ANA DOS SANTOS' => 'Ana dos Santos', 'Ana McDonald' => 'Ana McDonald'] as $la => $aqui) {
            Http::swap(new \Illuminate\Http\Client\Factory);
            $this->portal([['nome_completo' => $la] + $this->pessoa()]);
            $this->buscar('qualquer')->assertJsonPath('pessoas.0.nome', $aqui);
        }
    }

    public function test_cpf_nao_vai_para_quem_nao_e_o_unico_resultado(): void
    {
        $this->portal([$this->pessoa(), ['id' => '22222222-2222-4222-8222-222222222222'] + $this->pessoa()]);
        $this->buscar(self::CPF);
        $this->escolher($this->a['d1'])->assertCreated()->assertJsonPath('data.cpf', null);
    }

    public function test_recusa_quem_nao_foi_buscado_inativo_e_departamento_de_outra_empresa(): void
    {
        $this->escolher($this->a['d1'])->assertStatus(422);
        $this->portal([$this->pessoa()]);
        $this->buscar('Ana Souza');
        $b = $this->empresa('B', 2);
        $this->postJson(self::URL, ['cadastro_id' => self::ANA, 'filial_id' => $b['filial']->id, 'departamento_id' => $b['d1']->id])->assertStatus(422);
        $this->assertSame(0, Responsavel::query()->count());

        $this->escolher($this->a['d1'])->assertCreated();
        Responsavel::query()->sole()->update(['status' => 'inativo']);
        $this->escolher($this->a['d1'])->assertStatus(422);
    }

    public function test_sem_permissao_no_portal_ou_fora_do_ar_mostra_so_os_daqui(): void
    {
        Responsavel::query()->create(['empresa_id' => $this->a['empresa']->id, 'filial_id' => $this->a['filial']->id, 'departamento_id' => $this->a['d1']->id, 'nome' => 'Ana Local', 'matricula' => 'M1', 'status' => 'ativo']);
        $this->portal([], 403);
        $this->assertStringContainsString('administra', $this->buscar('ana')->assertOk()->assertJsonPath('cadastrados.0.nome', 'Ana Local')->json('aviso'));
    }

    public function test_portal_fora_do_ar_avisa(): void
    {
        $this->portal([], 503);
        $this->assertStringContainsString('não respondeu', $this->buscar('ana')->assertOk()->json('aviso'));
    }

    public function test_leitura_nao_busca_nem_cadastra(): void
    {
        $this->entrar(RoleEnum::AUDITOR);
        $this->buscar('Ana')->assertForbidden();
        $this->escolher($this->a['d1'])->assertForbidden();
    }

    private function portal(array $pessoas, int $status = 200, ?string $cpf = null, int $statusCpf = 200): void
    {
        Http::fake([
            '*/openid-connect/token' => Http::response(['access_token' => 'servico']),
            '*/servico/diretorio/*/cpf*' => Http::response(['dados' => ['cpf' => $cpf]], $statusCpf),
            '*/servico/diretorio*' => Http::response(['dados' => $pessoas, 'paginacao' => ['total' => count($pessoas)]], $status),
        ]);
    }

    private function pessoa(): array
    {
        return ['id' => self::ANA, 'nome_completo' => 'Ana Souza', 'campus' => ['slug' => 'niteroi', 'nome' => 'Niterói'], 'vinculos' => ['voluntario'], 'telefone_final' => '1234', 'jaEntra' => false];
    }

    private function buscar(string $termo)
    {
        return $this->postJson(self::URL.'/busca', ['termo' => $termo]);
    }

    private function escolher(Departamento $departamento)
    {
        return $this->postJson(self::URL, ['cadastro_id' => self::ANA, 'filial_id' => $departamento->filial_id, 'departamento_id' => $departamento->id]);
    }

    private function entrar(RoleEnum $perfil): void
    {
        $empresa = $this->a['empresa'];
        $usuario = Usuario::query()->create(['empresa_id' => $empresa->id, 'nome' => $perfil->value, 'email' => strtolower($perfil->value).'@teste.local', 'password' => 'secret123', 'role' => $perfil->value, 'ativo' => true]);
        $usuario->forceFill(['nwb_sub' => $perfil === RoleEnum::ADMIN_EMPRESA ? 'sub-quem' : 'sub-outro'])->save();
        $usuario->empresas()->attach($empresa->id, ['perfil' => $perfil->value, 'created_at' => now()]);
        $this->actingAsComTermo($usuario);
        $this->withHeader('X-Empresa-Id', (string) $empresa->id);
    }

    /** @return array<string, mixed> */
    private function empresa(string $nome, int $n): array
    {
        $empresa = Empresa::query()->create(['razao_social' => $nome, 'nome_fantasia' => $nome, 'cnpj' => str_pad((string) $n, 14, '0', STR_PAD_LEFT), 'inscricao_estadual' => "IE{$n}", 'email' => "{$nome}@teste.local", 'telefone' => '1', 'status' => 'ativo']);
        $filial = Filial::query()->create(['empresa_id' => $empresa->id, 'nome' => 'Matriz', 'codigo' => "F{$n}", 'cnpj' => str_pad("9{$n}", 14, '0', STR_PAD_LEFT), 'endereco' => 'Rua', 'cidade' => 'C', 'estado' => 'RJ', 'status' => 'ativo']);
        $base = ['empresa_id' => $empresa->id, 'filial_id' => $filial->id];
        $base['unidade_administrativa_id'] = UnidadeAdministrativa::query()->create($base + ['nome' => 'U', 'codigo' => "U{$n}", 'status' => 'ativo'])->id;
        $dep = fn (string $d) => Departamento::query()->create($base + ['nome' => $d, 'codigo' => $d.$n, 'status' => 'ativo']);

        return ['empresa' => $empresa, 'filial' => $filial, 'd1' => $dep('D1'), 'd2' => $dep('D2')];
    }
}
