<?php

namespace Tests\Feature;

use App\Domain\AssetMovements\Models\HistoricoLocalizacaoBem;
use App\Domain\AssetMovements\Models\TransferenciaBem;
use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\AssetRegistry\Models\PlaquetaPatrimonial;
use App\Domain\AssetRegistry\Models\TipoProduto;
use App\Domain\Auth\Enums\RoleEnum;
use App\Domain\Auth\Models\Usuario;
use App\Domain\Depreciation\Models\DepreciacaoBem;
use App\Domain\Depreciation\Models\FechamentoDepreciacao;
use App\Domain\Depreciation\Models\MetodoDepreciacao;
use App\Domain\Depreciation\Services\DepreciacaoService;
use App\Domain\Depreciation\Services\RazaoDepreciacaoService;
use App\Domain\Inventory\Models\Inventario;
use App\Domain\Organization\Models\Departamento;
use App\Domain\Organization\Models\Empresa;
use App\Domain\Organization\Models\Filial;
use App\Domain\Organization\Models\Local;
use App\Domain\Organization\Models\Responsavel;
use App\Domain\Organization\Models\UnidadeAdministrativa;
use Database\Seeders\NwbAssetAuthSeeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Transferencia entre pessoas, setores e locais, na mesma empresa ou entre empresas. */
class TransferenciaEntreEmpresasTest extends TestCase
{
    private const MOVER = '/api/v1/transferencias-bens/mover';

    /** @var array<string, mixed> */
    private array $a;

    /** @var array<string, mixed> */
    private array $b;

    protected function setUp(): void
    {
        parent::setUp();
        Artisan::call('migrate:fresh', ['--force' => true]);
        $this->seed(NwbAssetAuthSeeder::class);
        $this->travelTo('2026-12-20 12:00:00');
        $this->a = $this->empresa('A', 1);
        $this->b = $this->empresa('B', 2);
        $this->entrar(RoleEnum::SUPER_ADMIN);
    }

    public function test_na_mesma_empresa_muda_de_setor_e_so_troca_a_pessoa_se_escolher(): void
    {
        $bem = $this->a['bem1'];
        $bem->update(['responsavel_id' => $this->a['ana']->id]);

        $this->mover([$bem, $this->a['bem2']], $this->a['sala2'])->assertCreated()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.origem.setor', 'D1')->assertJsonPath('data.0.destino.setor', 'D2')
            ->assertJsonPath('data.0.destino.responsavel', 'ana')->assertJsonPath('data.0.muda_de_empresa', false);
        $this->assertSame([$this->a['sala2']->id, $this->a['ana']->id], [$bem->fresh()->local_id, $bem->fresh()->responsavel_id]);
        $this->assertNull($this->a['bem2']->fresh()->responsavel_id);

        // Mesma sala, outra pessoa. E nada mudando, nao e transferencia.
        $this->mover([$bem], $this->a['sala2'], $this->a['bia'])->assertCreated();
        $this->assertSame($this->a['bia']->id, $bem->fresh()->responsavel_id);
        $this->mover([$bem], $this->a['sala2'])->assertStatus(422);

        // So a pessoa, cada um onde esta.
        $this->mover([$bem, $this->a['bem2']], $this->a['sala1'], $this->a['ana'], ['destino_local_id' => null])->assertCreated();
        $this->assertSame([$this->a['sala2']->id, $this->a['ana']->id], [$this->a['bem2']->fresh()->local_id, $this->a['bem2']->fresh()->responsavel_id]);
        $this->mover([$bem], $this->b['sala1'], null, ['destino_local_id' => null])->assertStatus(422)->assertJsonValidationErrors('destino_local_id');

        // Um bem invalido no meio: nenhum vai.
        $this->mover([$this->a['bem2'], $this->b['bem1']], $this->a['sala1'])->assertStatus(422);
        $this->assertSame($this->a['sala2']->id, $this->a['bem2']->fresh()->local_id);
        // Pessoa de outra empresa nao serve.
        $this->mover([$bem], $this->a['sala1'], $this->b['ana'])->assertStatus(422)->assertJsonValidationErrors('destino_responsavel_id');
        $this->mover([$bem], $this->a['sala1'], null, ['data_transferencia' => '2027-01-15'])->assertStatus(422)->assertJsonValidationErrors('data_transferencia');
    }

    public function test_entre_empresas_leva_o_bem_inteiro_e_deixa_o_passado_na_origem(): void
    {
        $bem = $this->a['bem1'];
        $produto = TipoProduto::query()->create(['empresa_id' => $this->a['empresa']->id, 'nome' => 'Notebook', 'ativo' => true]);
        $bem->update(['tipo_produto_id' => $produto->id, 'responsavel_id' => $this->a['ana']->id]);
        $etiqueta = PlaquetaPatrimonial::query()->create([
            'bem_patrimonial_id' => $bem->id, 'empresa_id' => $bem->empresa_id, 'filial_id' => $bem->filial_id, 'codigo_plaqueta' => 'A-1', 'numero_plaqueta' => 'A-1',
            'codigo_barras_conteudo' => 'A-1', 'link_consulta' => 'x', 'qr_code_conteudo' => 'A-1', 'status' => 'VINCULADA', 'data_geracao' => '2026-12-01',
        ]);
        $foto = DB::table('bem_patrimonial_imagens')->insertGetId([
            'bem_patrimonial_id' => $bem->id, 'empresa_id' => $bem->empresa_id, 'filial_id' => $bem->filial_id, 'caminho_arquivo' => 'x.jpg', 'nome_original' => 'x.jpg', 'mime_type' => 'image/jpeg',
        ]);
        MetodoDepreciacao::query()->firstOrCreate(['codigo' => 'LINHA_RETA'], ['nome' => 'Linha Reta', 'descricao' => '-']);
        app(DepreciacaoService::class)->sincronizarRegrasPadraoPorEmpresa($this->a['empresa']->id);
        app(DepreciacaoService::class)->sincronizarRegrasPadraoPorEmpresa($this->b['empresa']->id);
        $razao = app(RazaoDepreciacaoService::class);
        $razao->processarAte($this->a['empresa']->id, '2026-10-31');
        $razao->fechar($this->a['empresa']->id, '2026-10-01', 'fiscal');
        $razao->processarAte($this->a['empresa']->id, '2026-12-31');

        $resposta = $this->mover([$bem], $this->b['sala1'], $this->b['bia'])->assertCreated()
            ->assertJsonPath('data.0.muda_de_empresa', true)
            ->assertJsonPath('data.0.bem.nome', 'Notebook')
            ->assertJsonPath('data.0.origem.empresa', 'A')->assertJsonPath('data.0.destino.empresa', 'B')->assertJsonPath('data.0.destino.responsavel', 'bia');
        $id = $resposta->json('data.0.id');

        $bem->refresh();
        $this->assertSame([$this->b['empresa']->id, $this->b['sala1']->id, $this->b['bia']->id], [$bem->empresa_id, $bem->local_id, $bem->responsavel_id]);
        $this->assertSame('Notebook', $bem->nome);
        $this->assertSame($this->b['empresa']->id, $bem->tipoProduto->empresa_id);
        $this->assertSame($this->b['empresa']->id, $etiqueta->fresh()->empresa_id);
        $this->assertSame($this->b['empresa']->id, (int) DB::table('bem_patrimonial_imagens')->where('id', $foto)->value('empresa_id'));

        // Novembro e antes ficam em A; dezembro em diante e de B, sem repetir mes.
        $porEmpresa = fn () => DepreciacaoBem::query()->where('bem_patrimonial_id', $bem->id)->orderBy('competencia')->get()
            ->groupBy('empresa_id')->map(fn ($linhas) => $linhas->map(fn ($linha) => substr((string) $linha->competencia, 0, 7))->all())->all();
        $antes = collect(range(1, 11))->map(fn ($mes) => sprintf('2026-%02d', $mes))->all();
        $this->assertSame([$this->a['empresa']->id => $antes], $porEmpresa());
        $razao->processarAte($this->b['empresa']->id, '2026-12-31');
        $razao->processarAte($this->a['empresa']->id, '2026-12-31');
        $this->assertSame([$this->a['empresa']->id => $antes, $this->b['empresa']->id => ['2026-12']], $porEmpresa());

        // As duas empresas veem a transferencia; o bem, so a nova.
        $this->getJson('/api/v1/transferencias-bens')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.bem.tombo', 'A-1');
        $this->getJson("/api/v1/bens/{$bem->id}")->assertNotFound();
        $this->putJson("/api/v1/transferencias-bens/{$id}", ['motivo' => 'Cessão'])->assertOk()->assertJsonPath('data.motivo', 'Cessão');
        $this->putJson("/api/v1/transferencias-bens/{$id}", ['data_transferencia' => '2026-12-01'])->assertStatus(422);
        $this->naEmpresa('b');
        $this->getJson('/api/v1/transferencias-bens')->assertOk()->assertJsonPath('data.0.motivo', 'Cessão');
        $this->getJson("/api/v1/bens/{$bem->id}")->assertOk();

        // Desfazer devolve tudo.
        $this->deleteJson("/api/v1/transferencias-bens/{$id}")->assertOk();
        $bem->refresh();
        $this->assertSame([$this->a['empresa']->id, $this->a['sala1']->id, $this->a['ana']->id, $produto->id], [$bem->empresa_id, $bem->local_id, $bem->responsavel_id, $bem->tipo_produto_id]);
        $this->assertSame($this->a['empresa']->id, $etiqueta->fresh()->empresa_id);
        $this->assertNull(HistoricoLocalizacaoBem::query()->sole()->data_fim);
        $razao->processarAte($this->a['empresa']->id, '2026-12-31');
        $this->assertSame([$this->a['empresa']->id => [...$antes, '2026-12']], $porEmpresa());
    }

    public function test_barra_o_que_deixaria_a_outra_empresa_errada(): void
    {
        $bem = $this->a['bem1'];
        $inventario = Inventario::query()->create(['empresa_id' => $bem->empresa_id, 'filial_id' => $bem->filial_id, 'nome' => 'Anual', 'data_inicio' => '2026-12-01', 'status' => 'EM_ANDAMENTO']);
        DB::table('inventario_itens')->insert(['inventario_id' => $inventario->id, 'bem_patrimonial_id' => $bem->id]);
        $this->assertStringContainsString('inventário "Anual"', $this->mover([$bem], $this->b['sala1'])->assertStatus(422)->json('message'));
        $this->mover([$bem], $this->a['sala2'])->assertCreated();
        $inventario->update(['status' => 'FINALIZADO']);

        $this->b['bem1']->update(['numero_tombo' => 'A-1']);
        $this->assertStringContainsString('já é usado em B', $this->mover([$bem], $this->b['sala1'])->assertStatus(422)->json('message'));
        $this->b['bem1']->update(['numero_tombo' => 'B-1']);

        FechamentoDepreciacao::query()->create(['empresa_id' => $this->b['empresa']->id, 'base_regra' => 'fiscal', 'competencia' => '2026-12-01', 'fechado_em' => now()]);
        $this->mover([$bem], $this->b['sala1'])->assertStatus(422)->assertJsonValidationErrors('data_transferencia');
        FechamentoDepreciacao::query()->delete();
        $this->assertSame($this->a['empresa']->id, $bem->fresh()->empresa_id);

        // Foi para B e la mudou de sala: so a ultima se desfaz.
        $primeira = $this->mover([$bem], $this->b['sala1'])->assertCreated()->json('data.0.id');
        $this->naEmpresa('b');
        $segunda = $this->mover([$bem], $this->b['sala2'])->assertCreated()->json('data.0.id');
        $this->deleteJson("/api/v1/transferencias-bens/{$primeira}")->assertStatus(422);
        $this->deleteJson("/api/v1/transferencias-bens/{$segunda}")->assertOk();
        $this->assertSame($this->b['sala1']->id, $bem->fresh()->local_id);
        $this->deleteJson("/api/v1/transferencias-bens/{$primeira}")->assertOk();
        $this->assertSame($this->a['sala2']->id, $bem->fresh()->local_id);
    }

    public function test_precisa_de_permissao_nas_duas_empresas(): void
    {
        $this->entrar(RoleEnum::GESTOR_PATRIMONIAL);
        $this->mover([$this->a['bem1']], $this->b['sala1'])->assertForbidden();
        $this->getJson('/api/v1/transferencias-bens/opcoes?destino_empresa_id='.$this->b['empresa']->id)->assertForbidden();
        $this->getJson('/api/v1/transferencias-bens/opcoes')->assertOk()->assertJsonCount(1, 'data.empresas')->assertJsonCount(2, 'data.destino.locais');
        $this->assertSame($this->a['empresa']->id, $this->a['bem1']->fresh()->empresa_id);

        // Nas duas, mas so para consultar em B.
        $usuario = Usuario::query()->latest('id')->first();
        $usuario->empresas()->attach($this->b['empresa']->id, ['perfil' => RoleEnum::AUDITOR->value, 'created_at' => now()]);
        $this->actingAsComTermo($usuario->fresh());
        $this->mover([$this->a['bem1']], $this->b['sala1'])->assertForbidden();
        $usuario->empresas()->updateExistingPivot($this->b['empresa']->id, ['perfil' => RoleEnum::GESTOR_PATRIMONIAL->value]);
        $this->actingAsComTermo($usuario->fresh());
        $this->mover([$this->a['bem1']], $this->b['sala1'])->assertCreated();
    }

    public function test_termo_ja_sai_com_setor_local_e_a_transferencia(): void
    {
        $bem = $this->a['bem1'];
        $antigo = $this->emitir($bem, $this->a['ana'])->assertCreated()
            ->assertJsonPath('data.itens.0.setor', 'D1')->assertJsonPath('data.itens.0.local', 'Sala 1')->assertJsonPath('data.itens.0.transferencia', null)->json('data.id');
        // Falta assinar: nao sai.
        $this->mover([$bem], $this->b['sala1'], $this->b['bia'])->assertStatus(422);
        $this->postJson("/api/v1/termos-entrega/{$antigo}/assinado", ['arquivo' => UploadedFile::fake()->image('v.png', 20, 20)])->assertOk();
        $this->travel(1)->minutes();

        $id = $this->mover([$bem], $this->b['sala1'], $this->b['bia'])->assertCreated()->json('data.0.id');
        $this->getJson("/api/v1/termos-entrega/{$antigo}")->assertJsonPath('data.status', 'ENCERRADO')->assertJsonPath('data.itens.0.liberado_motivo', 'TRANSFERENCIA');

        $this->naEmpresa('b');
        $opcao = collect($this->getJson('/api/v1/termos-entrega/opcoes')->json('data.bens'))->firstWhere('id', $bem->id);
        $this->assertSame([$this->b['bia']->id, 'D1', 'Sala 1'], [$opcao['responsavel_id'], $opcao['setor'], $opcao['local']]);
        // Termo de outra pessoa nao descreve a transferencia feita para a Bia.
        $outro = $this->emitir($bem, $this->b['ana'])->assertJsonPath('data.itens.0.transferencia', null)->json('data.id');
        $this->postJson("/api/v1/termos-entrega/{$outro}/cancelar", ['motivo' => 'Pessoa errada'])->assertOk();

        $novo = $this->emitir($bem, $this->b['bia'])->assertCreated()
            ->assertJsonPath('data.itens.0.transferencia.de', ['empresa' => 'A', 'cnpj' => str_pad('1', 14, '0', STR_PAD_LEFT), 'filial' => 'Matriz', 'setor' => 'D1', 'local' => 'Sala 1', 'responsavel' => 'ana'])
            ->assertJsonPath('data.itens.0.transferencia.para.empresa', 'B')->assertJsonPath('data.itens.0.transferencia.para.responsavel', 'bia')
            ->assertJsonPath('data.itens.0.transferencia.motivo', 'Troca')->json('data.id');

        // Com termo no destino, desfazer fica barrado ate cancelar o termo.
        $this->deleteJson("/api/v1/transferencias-bens/{$id}")->assertStatus(422);
        $this->postJson("/api/v1/termos-entrega/{$novo}/cancelar", ['motivo' => 'Engano'])->assertOk();
        $this->deleteJson("/api/v1/transferencias-bens/{$id}")->assertOk();
        $this->assertSame($antigo, $bem->fresh()->termoAtivo()['id']);
        $this->assertSame(0, TransferenciaBem::query()->count());
    }

    private function mover(array $bens, Local $local, ?Responsavel $pessoa = null, array $outros = [])
    {
        return $this->postJson(self::MOVER, $outros + [
            'bens' => array_map(fn (BemPatrimonial $bem) => $bem->id, $bens), 'destino_empresa_id' => $local->empresa_id, 'destino_local_id' => $local->id,
            'destino_responsavel_id' => $pessoa?->id, 'data_transferencia' => '2026-12-20', 'motivo' => 'Troca',
        ]);
    }

    private function emitir(BemPatrimonial $bem, Responsavel $pessoa)
    {
        return $this->postJson('/api/v1/termos-entrega', [
            'responsavel_id' => $pessoa->id, 'data_entrega' => '2026-12-20', 'uso_exclusivo' => true, 'itens' => [['bem_patrimonial_id' => $bem->id]],
        ]);
    }

    private function naEmpresa(string $qual): void
    {
        $this->withHeader('X-Empresa-Id', (string) $this->{$qual}['empresa']->id);
    }

    private function entrar(RoleEnum $perfil): void
    {
        $empresa = $this->a['empresa'];
        $usuario = Usuario::query()->create(['empresa_id' => $empresa->id, 'nome' => 'U', 'email' => $perfil->value.'@teste.local', 'password' => 'secret123', 'role' => $perfil->value, 'ativo' => true]);
        $usuario->empresas()->attach($empresa->id, ['perfil' => $perfil->value, 'created_at' => now()]);
        $this->actingAsComTermo($usuario);
        $this->naEmpresa('a');
    }

    /** @return array<string, mixed> */
    private function empresa(string $nome, int $n): array
    {
        $empresa = Empresa::query()->create(['razao_social' => "{$nome} LTDA", 'nome_fantasia' => $nome, 'cnpj' => str_pad((string) $n, 14, '0', STR_PAD_LEFT), 'inscricao_estadual' => "IE{$n}", 'email' => "{$nome}@teste.local", 'telefone' => '1199999999', 'status' => 'ativo']);
        $filial = Filial::query()->create(['empresa_id' => $empresa->id, 'nome' => 'Matriz', 'codigo' => "F{$n}", 'cnpj' => str_pad("9{$n}", 14, '0', STR_PAD_LEFT), 'endereco' => 'Rua', 'cidade' => 'C', 'estado' => 'RJ', 'status' => 'ativo']);
        $base = ['empresa_id' => $empresa->id, 'filial_id' => $filial->id];
        $base['unidade_administrativa_id'] = UnidadeAdministrativa::query()->create($base + ['nome' => 'U', 'codigo' => "U{$n}", 'descricao' => 'u', 'status' => 'ativo'])->id;
        $setor = fn (int $i) => Departamento::query()->create($base + ['nome' => "D{$i}", 'codigo' => "D{$i}{$n}", 'descricao' => 'd', 'status' => 'ativo'])->id;
        [$d1, $d2] = [$setor(1), $setor(2)];
        $sala = fn (int $i, int $d) => Local::query()->create($base + ['departamento_id' => $d, 'nome' => "Sala {$i}", 'codigo' => "L{$i}{$n}", 'endereco' => 'R', 'descricao' => 'l', 'status' => 'ativo']);
        [$sala1, $sala2] = [$sala(1, $d1), $sala(2, $d2)];
        $pessoa = fn (string $quem) => Responsavel::query()->create(['empresa_id' => $empresa->id, 'filial_id' => $filial->id, 'departamento_id' => $d1, 'nome' => $quem, 'matricula' => $quem.$n, 'cpf' => null, 'email' => $quem.$n.'@teste.local', 'telefone' => '1', 'status' => 'ativo']);
        $bem = fn (int $i) => BemPatrimonial::query()->create($base + ['departamento_id' => $d1, 'local_id' => $sala1->id, 'numero_tombo' => "{$nome}-{$i}", 'descricao' => "Bem {$i}", 'categoria' => 'Informática', 'data_aquisicao' => '2026-01-01', 'valor_aquisicao' => 1200, 'valor_residual' => 0, 'status_bem' => 'ativo', 'estado_conservacao' => 'novo']);

        return ['empresa' => $empresa, 'filial' => $filial, 'sala1' => $sala1, 'sala2' => $sala2, 'bem1' => $bem(1), 'bem2' => $bem(2), 'ana' => $pessoa('ana'), 'bia' => $pessoa('bia')];
    }
}
