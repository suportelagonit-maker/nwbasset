<?php

namespace Tests\Feature;

use App\Domain\AssetMovements\Models\ResponsabilidadeBem;
use App\Domain\AssetMovements\Models\TermoEntrega;
use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Auth\Enums\RoleEnum;
use App\Domain\Auth\Models\Usuario;
use App\Domain\Organization\Models\Departamento;
use App\Domain\Organization\Models\Empresa;
use App\Domain\Organization\Models\Filial;
use App\Domain\Organization\Models\Local;
use App\Domain\Organization\Models\Responsavel;
use App\Domain\Organization\Models\UnidadeAdministrativa;
use Database\Seeders\NwbAssetAuthSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Tests\TestCase;

/** Entrega de bens com termo: um bem em um termo ativo por vez. */
class TermoEntregaTest extends TestCase
{
    private const URL = '/api/v1/termos-entrega';

    /** @var array<string, mixed> */
    private array $a;

    /** @var array<string, mixed> */
    private array $b;

    protected function setUp(): void
    {
        parent::setUp();
        Artisan::call('migrate:fresh', ['--force' => true]);
        $this->seed(NwbAssetAuthSeeder::class);
        $this->a = $this->empresa('A', 1);
        $this->b = $this->empresa('B', 2);
        $this->entrar(RoleEnum::SUPER_ADMIN);
    }

    public function test_bem_em_termo_fica_indisponivel_e_volta_na_devolucao(): void
    {
        $termo = $this->emitir([$this->a['bem1']])->assertCreated()
            ->assertJsonPath('data.numero', 'TR-'.now()->format('Y').'-0001')
            ->assertJsonPath('data.pessoa.cpf', '11122233344')
            ->assertJsonPath('data.itens.0.tombo', 'A-1');
        $this->assertStringContainsString('A LTDA', $termo->json('data.texto'));
        $id = $termo->json('data.id');

        $opcoes = collect($this->getJson(self::URL.'/opcoes')->assertOk()->json('data.bens'))->keyBy('tombo');
        $this->assertSame('TR-'.now()->format('Y').'-0001', $opcoes['A-1']['termo']['numero']);
        $this->assertNull($opcoes['A-2']['termo']);
        $this->assertCount(2, $opcoes);

        // Nem em outro termo, nem trocando o responsavel no cadastro.
        $this->emitir([$this->a['bem2'], $this->a['bem1']], $this->a['p2'])->assertStatus(422)->assertJsonValidationErrors('itens');
        $this->putJson('/api/v1/bens/'.$this->a['bem1']->id, ['responsavel_id' => $this->a['p2']->id])->assertStatus(422)->assertJsonValidationErrors('responsavel_id');
        $this->deleteJson('/api/v1/bens/'.$this->a['bem1']->id)->assertStatus(409);

        // Antes de assinar o bem ainda nao e da pessoa, e nao ha o que devolver.
        $this->assertNull($this->a['bem1']->fresh()->responsavel_id);
        $item = $termo->json('data.itens.0.id');
        $devolucao = ['data_devolucao' => '2026-12-28', 'recebido_por' => 'Renato', 'itens' => [['id' => $item, 'estado' => 'Bom']]];
        $this->postJson(self::URL."/{$id}/devolucao", $devolucao)->assertStatus(422);

        $this->assinar($id)->assertOk()->assertJsonPath('data.status', 'ASSINADO');
        $this->assertSame($this->a['p1']->id, $this->a['bem1']->fresh()->responsavel_id);
        $this->assertNull(ResponsabilidadeBem::query()->sole()->data_fim);

        // Editar o resto do cadastro continua possivel, mesmo com pessoa de outro setor.
        $this->putJson('/api/v1/bens/'.$this->a['bem1']->id, ['responsavel_id' => $this->a['p1']->id, 'marca' => 'Dell'])->assertOk();

        $this->postJson(self::URL."/{$id}/devolucao", $devolucao)->assertOk()->assertJsonPath('data.status', 'ENCERRADO');
        $this->assertNull($this->a['bem1']->fresh()->responsavel_id);
        $this->assertSame('2026-12-28', ResponsabilidadeBem::query()->sole()->data_fim->toDateString());
        $this->emitir([$this->a['bem1']], $this->a['p2'])->assertCreated()->assertJsonPath('data.numero', 'TR-'.now()->format('Y').'-0002');
    }

    public function test_transferencia_para_outra_pessoa_tira_do_termo_e_desfazer_devolve(): void
    {
        $id = $this->emitir([$this->a['bem1'], $this->a['bem2']])->json('data.id');
        $this->transferir($this->a['bem1'], $this->a['p2'])->assertStatus(422);
        $this->assinar($id)->assertOk();

        // So mudou de sala: continua com a mesma pessoa e no mesmo termo.
        $this->transferir($this->a['bem2'], null, $this->a['local2'])->assertSuccessful();
        $this->assertNotNull($this->a['bem2']->fresh()->itemTermoAtivo);

        // Mesma sala, outra pessoa.
        $transferencia = $this->transferir($this->a['bem1'], $this->a['p2'])->assertSuccessful()->json('data.id');
        $this->assertSame($this->a['p2']->id, $this->a['bem1']->fresh()->responsavel_id);
        $this->getJson(self::URL."/{$id}")->assertJsonPath('data.status', 'ASSINADO')->assertJsonPath('data.itens.0.liberado_motivo', 'TRANSFERENCIA');

        $novo = $this->emitir([$this->a['bem1']], $this->a['p2'])->assertCreated()->json('data.id');
        $this->deleteJson("/api/v1/transferencias-bens/{$transferencia}")->assertStatus(422);
        $this->postJson(self::URL."/{$novo}/cancelar", ['motivo' => 'Emitido por engano'])->assertOk()->assertJsonPath('data.status', 'CANCELADO');
        $this->deleteJson("/api/v1/transferencias-bens/{$transferencia}")->assertOk();
        $this->assertSame($id, $this->a['bem1']->fresh()->termoAtivo()['id']);
        $this->assertSame($this->a['p1']->id, $this->a['bem1']->fresh()->responsavel_id);
    }

    public function test_responsavel_de_outro_departamento_serve_mas_de_outra_empresa_nao(): void
    {
        $url = '/api/v1/bens/'.$this->a['bem1']->id;
        $this->putJson($url, ['responsavel_id' => $this->b['p1']->id])->assertStatus(422)->assertJsonValidationErrors('responsavel_id');
        $this->putJson($url, ['responsavel_id' => $this->a['p1']->id])->assertOk();
        $this->assertSame($this->a['p1']->id, $this->a['bem1']->fresh()->responsavel_id);

        $this->transferir($this->a['bem2'], $this->b['p1'])->assertStatus(422);
        $this->transferir($this->a['bem2'], $this->a['p1'])->assertSuccessful();
        $this->assertSame($this->a['p1']->id, $this->a['bem2']->fresh()->responsavel_id);
    }

    public function test_baixa_tira_do_termo_e_termo_assinado_nao_se_cancela(): void
    {
        $id = $this->emitir([$this->a['bem1']])->json('data.id');
        $this->assinar($id)->assertOk();
        $this->postJson(self::URL."/{$id}/cancelar", ['motivo' => 'Nao vale'])->assertStatus(422);
        $baixa = $this->postJson('/api/v1/baixas-bens', [
            'empresa_id' => $this->a['empresa']->id, 'filial_id' => $this->a['filial']->id, 'bem_patrimonial_id' => $this->a['bem1']->id,
            'data_baixa' => '2026-12-28', 'motivo_baixa' => 'EXTRAVIO', 'valor_baixa' => 0,
        ])->assertSuccessful()->json('data.id');
        $this->getJson(self::URL."/{$id}")->assertJsonPath('data.status', 'ENCERRADO');
        $this->emitir([$this->a['bem1']])->assertStatus(422);
        $this->deleteJson("/api/v1/baixas-bens/{$baixa}")->assertOk();
        $this->getJson(self::URL."/{$id}")->assertJsonPath('data.status', 'ASSINADO');
    }

    public function test_via_assinada_e_termo_ficam_so_na_empresa_e_com_permissao(): void
    {
        // Quem emite (gestor) tambem registra a assinatura.
        $this->entrar(RoleEnum::GESTOR_PATRIMONIAL);
        $id = $this->emitir([$this->a['bem1']])->json('data.id');
        $this->postJson(self::URL."/{$id}/assinado", ['arquivo' => UploadedFile::fake()->create('x.html', 5, 'text/html')])->assertStatus(422);
        $arquivo = $this->assinar($id)->json('data.arquivos.0.id');
        $this->get(self::URL."/{$id}/arquivos/{$arquivo}")->assertOk()->assertHeader('Content-Type', 'image/png');
        $this->assertStringNotContainsString('conteudo_base64', $this->getJson(self::URL)->getContent());

        $this->emitir([$this->b['bem1']])->assertStatus(422);
        $this->emitir([$this->a['bem2']], $this->b['p1'])->assertStatus(422);

        $this->putJson(self::URL.'/modelo', ['texto' => str_repeat('x', 60)])->assertForbidden();
        $this->entrar(RoleEnum::ADMIN_EMPRESA);
        $this->putJson(self::URL.'/modelo', ['texto' => str_repeat('Texto novo de {empresa}. ', 5)])->assertOk();
        $this->assertStringContainsString('Texto novo de A LTDA', $this->emitir([$this->a['bem2']])->json('data.texto'));
        $this->assertStringNotContainsString('Texto novo', $this->getJson(self::URL."/{$id}")->json('data.texto'));

        $this->entrar(RoleEnum::ADMIN_EMPRESA, 'b');
        $this->getJson(self::URL."/{$id}")->assertNotFound();
        $this->get(self::URL."/{$id}/arquivos/{$arquivo}")->assertNotFound();
        $this->getJson(self::URL)->assertOk()->assertJsonCount(0, 'data');

        $this->entrar(RoleEnum::OPERADOR_INVENTARIO);
        $this->postJson(self::URL, [])->assertForbidden();
        $this->assertSame(2, TermoEntrega::query()->count());
    }

    public function test_assina_pelo_celular_com_link_e_cpf_e_guarda_as_provas(): void
    {
        $id = $this->emitir([$this->a['bem1']])->json('data.id');
        $antigo = $this->postJson(self::URL."/{$id}/link")->assertOk()->json('data.codigo');
        $codigo = $this->postJson(self::URL."/{$id}/link")->assertOk()->json('data.codigo');
        $publico = "/api/v1/public/termos/{$codigo}";
        $this->app['auth']->forgetGuards();
        $this->flushHeaders();

        $this->getJson("/api/v1/public/termos/{$antigo}")->assertStatus(410);
        $capa = $this->getJson($publico)->assertOk()->assertJsonPath('data.primeiro_nome', 'ana')->assertJsonPath('data.assinado', false);
        $this->assertStringNotContainsString('11122233344', $capa->getContent());
        $this->assertStringNotContainsString('A-1', $capa->getContent());

        // CPF valido de outra pessoa, e numero que nem CPF e.
        $this->postJson("{$publico}/abrir", ['cpf' => '529.982.247-25'])->assertStatus(422)->assertJsonValidationErrors('cpf');
        $this->postJson("{$publico}/abrir", ['cpf' => '123'])->assertStatus(422);
        $this->postJson("{$publico}/abrir", ['cpf' => '111.222.333-44'])->assertOk()->assertJsonPath('data.itens.0.tombo', 'A-1');

        $assinatura = 'data:image/png;base64,'.base64_encode(UploadedFile::fake()->image('a.png', 300, 100)->get());
        $corpo = ['cpf' => '11122233344', 'aceite' => true, 'assinatura' => $assinatura];
        $this->postJson("{$publico}/assinar", ['aceite' => false] + $corpo)->assertStatus(422)->assertJsonValidationErrors('aceite');
        $this->postJson("{$publico}/assinar", ['assinatura' => 'data:image/png;base64,'.base64_encode('<svg/>')] + $corpo)->assertStatus(422)->assertJsonValidationErrors('assinatura');
        $this->assertNull($this->a['bem1']->fresh()->responsavel_id);

        $this->postJson("{$publico}/assinar", $corpo)->assertOk()->assertJsonPath('data.status', 'ASSINADO')->assertJsonPath('data.assinatura.integro', true);
        $this->assertSame($this->a['p1']->id, $this->a['bem1']->fresh()->responsavel_id);
        $this->postJson("{$publico}/assinar", $corpo)->assertStatus(422);
        $this->postJson("{$publico}/abrir", ['cpf' => '11122233344'])->assertOk()->assertJsonPath('data.assinatura.imagem', $assinatura);

        // Mexeram no documento guardado: o resumo denuncia.
        TermoEntrega::query()->whereKey($id)->update(['texto' => 'Outro texto']);
        $this->postJson("{$publico}/abrir", ['cpf' => '11122233344'])->assertJsonPath('data.assinatura.integro', false);

        $this->entrar(RoleEnum::ADMIN_EMPRESA);
        $this->postJson(self::URL."/{$id}/link")->assertStatus(422);
        $this->assertStringNotContainsString('link_hash', $this->getJson(self::URL)->getContent());
    }

    public function test_link_cai_com_cpf_errado_cancelamento_e_prazo(): void
    {
        $id = $this->emitir([$this->a['bem1']])->json('data.id');
        $link = fn (int $id) => '/api/v1/public/termos/'.$this->postJson(self::URL."/{$id}/link")->json('data.codigo');

        $url = $link($id);
        foreach ([422, 422, 422, 422, 410, 410] as $situacao) {
            $this->postJson("{$url}/abrir", ['cpf' => '52998224725'])->assertStatus($situacao);
        }

        $url = $link($id);
        $this->travel(25)->hours();
        $this->getJson($url)->assertStatus(410);
        $this->travelBack();
        $this->getJson($url)->assertOk();
        $this->postJson(self::URL."/{$id}/cancelar", ['motivo' => 'Desistiu'])->assertOk();
        $this->getJson($url)->assertStatus(410);

        // Sem CPF no cadastro, a pessoa informa o dela e ele entra no termo.
        $this->a['p2']->update(['cpf' => null]);
        $id = $this->emitir([$this->a['bem1']], $this->a['p2'])->json('data.id');
        $assinatura = 'data:image/png;base64,'.base64_encode(UploadedFile::fake()->image('a.png', 300, 100)->get());
        $this->postJson($link($id).'/assinar', ['cpf' => '52998224725', 'aceite' => true, 'assinatura' => $assinatura])
            ->assertOk()->assertJsonPath('data.pessoa.cpf', '52998224725')->assertJsonPath('data.assinatura.integro', true);
    }

    private function emitir(array $bens, ?Responsavel $pessoa = null)
    {
        return $this->postJson(self::URL, [
            'responsavel_id' => ($pessoa ?? $this->a['p1'])->id, 'data_entrega' => '2026-12-22', 'uso_exclusivo' => true,
            'itens' => array_map(fn (BemPatrimonial $bem) => ['bem_patrimonial_id' => $bem->id, 'acessorios' => 'Fonte'], $bens),
        ]);
    }

    private function assinar(int $id)
    {
        return $this->postJson(self::URL."/{$id}/assinado", ['arquivo' => UploadedFile::fake()->image('via.png', 20, 20)]);
    }

    private function transferir(BemPatrimonial $bem, ?Responsavel $para, ?Local $local = null)
    {
        $bem = $bem->fresh();
        $base = ['unidade_administrativa_id' => $bem->unidade_administrativa_id, 'departamento_id' => $bem->departamento_id, 'local_id' => $bem->local_id];
        $destino = ['local_id' => $local?->id ?? $bem->local_id] + $base;

        return $this->postJson('/api/v1/transferencias-bens', [
            'empresa_id' => $bem->empresa_id, 'filial_id' => $bem->filial_id, 'bem_patrimonial_id' => $bem->id,
            'origem_responsavel_id' => $bem->responsavel_id, 'destino_responsavel_id' => $para?->id, 'atualizar_responsavel_bem' => '1',
            'data_transferencia' => '2026-12-26', 'motivo' => 'Troca',
        ] + collect($base)->mapWithKeys(fn ($v, $k) => ["origem_{$k}" => $v])->all() + collect($destino)->mapWithKeys(fn ($v, $k) => ["destino_{$k}" => $v])->all());
    }

    private function entrar(RoleEnum $perfil, string $qual = 'a'): void
    {
        $empresa = $this->{$qual}['empresa'];
        $usuario = Usuario::query()->create([
            'empresa_id' => $empresa->id, 'nome' => $perfil->value, 'email' => strtolower($perfil->value).$qual.'@teste.local',
            'password' => 'secret123', 'role' => $perfil->value, 'ativo' => true,
        ]);
        $usuario->empresas()->attach($empresa->id, ['perfil' => $perfil->value, 'created_at' => now()]);
        $this->actingAsComTermo($usuario);
        $this->withHeader('X-Empresa-Id', (string) $empresa->id);
    }

    /** @return array<string, mixed> */
    private function empresa(string $nome, int $n): array
    {
        $empresa = Empresa::query()->create(['razao_social' => "{$nome} LTDA", 'nome_fantasia' => $nome, 'cnpj' => str_pad((string) $n, 14, '0', STR_PAD_LEFT), 'inscricao_estadual' => "IE{$n}", 'email' => "{$nome}@teste.local", 'telefone' => '1199999999', 'status' => 'ativo']);
        $filial = Filial::query()->create(['empresa_id' => $empresa->id, 'nome' => 'Matriz', 'codigo' => "F{$n}", 'cnpj' => str_pad("9{$n}", 14, '0', STR_PAD_LEFT), 'endereco' => 'Rua', 'cidade' => 'C', 'estado' => 'RJ', 'status' => 'ativo']);
        $base = ['empresa_id' => $empresa->id, 'filial_id' => $filial->id];
        $unidade = UnidadeAdministrativa::query()->create($base + ['nome' => 'U', 'codigo' => "U{$n}", 'descricao' => 'u', 'status' => 'ativo']);
        $base['unidade_administrativa_id'] = $unidade->id;
        $dep = Departamento::query()->create($base + ['nome' => 'D1', 'codigo' => "D1{$n}", 'descricao' => 'd', 'status' => 'ativo']);
        $outro = Departamento::query()->create($base + ['nome' => 'D2', 'codigo' => "D2{$n}", 'descricao' => 'd', 'status' => 'ativo']);
        $base['departamento_id'] = $dep->id;
        $local = Local::query()->create($base + ['nome' => 'Sala 1', 'codigo' => "L1{$n}", 'endereco' => 'R', 'descricao' => 'l', 'status' => 'ativo']);
        $local2 = Local::query()->create($base + ['nome' => 'Sala 2', 'codigo' => "L2{$n}", 'endereco' => 'R', 'descricao' => 'l', 'status' => 'ativo']);
        $pessoa = fn (string $quem, int $departamento, string $cpf) => Responsavel::query()->create([
            'empresa_id' => $empresa->id, 'filial_id' => $filial->id, 'departamento_id' => $departamento, 'nome' => $quem, 'matricula' => $quem.$n, 'cpf' => $cpf,
            'email' => $quem.$n.'@teste.local', 'telefone' => '1', 'cargo' => 'Voluntário', 'status' => 'ativo',
        ]);
        $bem = fn (int $i) => BemPatrimonial::query()->create($base + [
            'local_id' => $local->id, 'numero_tombo' => "{$nome}-{$i}", 'descricao' => "Bem {$i}", 'categoria' => 'Informatica',
            'data_aquisicao' => '2026-01-01', 'valor_aquisicao' => 100, 'valor_residual' => 0, 'status_bem' => 'ativo', 'estado_conservacao' => 'Novo',
        ]);

        return ['empresa' => $empresa, 'filial' => $filial, 'local2' => $local2, 'bem1' => $bem(1), 'bem2' => $bem(2), 'p1' => $pessoa('ana', $outro->id, '11122233344'), 'p2' => $pessoa('bia', $dep->id, '55566677788')];
    }
}
