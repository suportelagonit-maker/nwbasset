<?php

namespace Tests\Feature;

use App\Domain\AssetMovements\Models\HistoricoLocalizacaoBem;
use App\Domain\AssetMovements\Services\BemMovimentacaoService;
use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\AssetRegistry\Models\PlaquetaPatrimonial;
use App\Domain\AssetRegistry\Services\PlaquetaImportacaoService;
use App\Domain\Dashboard\Queries\DashboardResumoQuery;
use App\Domain\Organization\Models\Departamento;
use App\Domain\Organization\Models\Empresa;
use App\Domain\Organization\Models\Filial;
use App\Domain\Organization\Models\Local;
use App\Domain\Organization\Models\UnidadeAdministrativa;
use App\Domain\Reports\Services\RelatorioPatrimonialService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Writer\XLSX\Writer;
use Tests\TestCase;

/** Defeitos achados no teste de ponta a ponta: importacao, transferencia e baixa. */
class FluxoPatrimonialTest extends TestCase
{
    private Empresa $empresa;

    private array $base;

    private Local $localA;

    private Local $localB;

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
        $this->base = [
            'empresa_id' => $this->empresa->id, 'filial_id' => $filial->id,
            'unidade_administrativa_id' => $unidade->id, 'departamento_id' => $departamento->id,
        ];
        $this->localA = Local::query()->create([...$this->base, 'nome' => 'A', 'codigo' => 'LOC-A', 'endereco' => 'R', 'descricao' => 'a', 'status' => 'ativo']);
        $this->localB = Local::query()->create([...$this->base, 'nome' => 'B', 'codigo' => 'LOC-B', 'endereco' => 'R', 'descricao' => 'b', 'status' => 'ativo']);
    }

    public function test_importa_csv_do_excel_em_portugues(): void
    {
        $csv = mb_convert_encoding("Número;Código;Observações\r\n9902;GRAF-9902;Recepção\r\n9903;GRAF-9903;\r\n9904;;sem codigo\r\n", 'Windows-1252', 'UTF-8');

        $resultado = $this->importar('etiquetas.csv', $csv);

        $this->assertSame([2, 1], [$resultado['importadas'], $resultado['ignoradas']]);
        $this->assertSame('Recepção', PlaquetaPatrimonial::query()->where('numero_plaqueta', '9902')->value('observacoes'));
    }

    public function test_importa_csv_com_virgula_e_bom(): void
    {
        $resultado = $this->importar('etiquetas.csv', "\xEF\xBB\xBFnumero_plaqueta,codigo_barras_conteudo\n9902,GRAF-9902\n");

        $this->assertSame(1, $resultado['importadas']);
    }

    public function test_importa_xlsx(): void
    {
        $arquivo = tempnam(sys_get_temp_dir(), 'plq').'.xlsx';
        $writer = new Writer();
        $writer->openToFile($arquivo);
        $writer->addRow(Row::fromValues(['numero_plaqueta', 'codigo_barras']));
        $writer->addRow(Row::fromValues([9902, 'GRAF-9902']));
        $writer->close();

        $resultado = app(PlaquetaImportacaoService::class)
            ->importar(new UploadedFile($arquivo, 'etiquetas.xlsx', null, null, true), $this->empresa->id);
        unlink($arquivo);

        $this->assertSame(1, $resultado['importadas']);
        $this->assertTrue(PlaquetaPatrimonial::query()->where('numero_plaqueta', '9902')->exists());
    }

    public function test_transferencia_registra_a_origem_aceita_edicao_e_desfaz_ao_excluir(): void
    {
        $bem = $this->bem('T-1', 1000);
        $servico = app(BemMovimentacaoService::class);
        $transferencia = $servico->registrarTransferencia($this->dadosTransferencia($bem));

        $this->assertSame($this->localB->id, $bem->fresh()->local_id);
        $origem = HistoricoLocalizacaoBem::query()->where('local_id', $this->localA->id)->sole();
        $this->assertSame('2026-12-01', $origem->data_inicio->toDateString());
        $this->assertSame('2026-12-15', $origem->data_fim->toDateString());

        $servico->atualizarTransferencia($transferencia, ['motivo' => 'Motivo corrigido']);
        $this->assertSame('Motivo corrigido', $transferencia->fresh()->motivo);
        $this->assertSame($this->localB->id, $bem->fresh()->local_id);

        $servico->removerTransferencia($transferencia->fresh());
        $this->assertSame($this->localA->id, $bem->fresh()->local_id);
        $this->assertNull($origem->fresh()->data_fim);
        $this->assertSame(1, HistoricoLocalizacaoBem::query()->count());
    }

    public function test_bem_baixado_sai_dos_totais_e_bem_sem_calculo_entra_no_valor_contabil(): void
    {
        $this->bem('T-1', 1000);
        $baixado = $this->bem('T-2', 500);
        $relatorio = app(RelatorioPatrimonialService::class);

        $this->assertSame(1500.0, (float) $relatorio->relatorioDepreciacao($this->empresa->id)->sum('valor_contabil'));

        app(BemMovimentacaoService::class)->registrarBaixa([
            'bem_patrimonial_id' => $baixado->id, 'empresa_id' => $this->empresa->id,
            'filial_id' => $this->base['filial_id'], 'data_baixa' => '2026-12-15',
            'motivo_baixa' => 'outro', 'valor_baixa' => 0,
        ]);

        $resumo = app(DashboardResumoQuery::class)->run([$this->empresa->id]);
        $this->assertSame([1, 1000.0], [$resumo->total_bens, $resumo->valor_total_patrimonio]);
        $this->assertSame(1, $relatorio->relatorioBensPorLocal($this->empresa->id)->sum('total_bens'));
        $this->assertSame(1000.0, (float) $relatorio->relatorioDepreciacao($this->empresa->id)->sum('valor_contabil'));
    }

    private function importar(string $nome, string $conteudo): array
    {
        return app(PlaquetaImportacaoService::class)
            ->importar(UploadedFile::fake()->createWithContent($nome, $conteudo), $this->empresa->id);
    }

    private function bem(string $tombo, float $valor): BemPatrimonial
    {
        return BemPatrimonial::query()->create([
            ...$this->base, 'local_id' => $this->localA->id, 'numero_tombo' => $tombo,
            'descricao' => "Bem {$tombo}", 'categoria' => 'Informatica', 'data_aquisicao' => '2026-12-01',
            'valor_aquisicao' => $valor, 'valor_residual' => 0, 'vida_util_anos' => 5,
            'status_bem' => 'ativo', 'estado_conservacao' => 'novo',
        ]);
    }

    private function dadosTransferencia(BemPatrimonial $bem): array
    {
        return [
            'bem_patrimonial_id' => $bem->id,
            'empresa_id' => $this->empresa->id, 'filial_id' => $this->base['filial_id'],
            'origem_unidade_administrativa_id' => $this->base['unidade_administrativa_id'],
            'origem_departamento_id' => $this->base['departamento_id'], 'origem_local_id' => $this->localA->id,
            'destino_unidade_administrativa_id' => $this->base['unidade_administrativa_id'],
            'destino_departamento_id' => $this->base['departamento_id'], 'destino_local_id' => $this->localB->id,
            'data_transferencia' => '2026-12-15', 'motivo' => 'Mudança',
        ];
    }
}
