<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Termo de responsabilidade assinado por quem recebe os bens. Texto, pessoa e
 * bens sao copiados: documento assinado nao muda quando o cadastro muda.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('termos_entrega_modelos', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('empresa_id')->unique()->constrained('empresas')->cascadeOnDelete();
            $table->text('texto');
            $table->timestamps();
        });

        Schema::create('termos_entrega', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('empresa_id')->constrained('empresas')->cascadeOnDelete();
            $table->foreignId('responsavel_id')->constrained('responsaveis')->restrictOnDelete();
            $table->string('numero', 30);
            $table->string('status', 20)->default('EMITIDO');
            $table->date('data_entrega');
            $table->boolean('uso_exclusivo')->default(true);
            $table->string('uso_descricao', 500)->nullable();
            $table->text('observacoes')->nullable();
            $table->text('texto');
            $table->json('dados');
            $table->timestamp('assinado_em')->nullable();
            $table->timestamp('cancelado_em')->nullable();
            $table->string('motivo_cancelamento', 500)->nullable();
            $table->foreignId('criado_por')->nullable()->constrained('usuarios')->nullOnDelete();
            $table->timestamps();
            $table->unique(['empresa_id', 'numero']);
            $table->index(['empresa_id', 'status']);
        });

        Schema::create('termos_entrega_itens', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('termo_id')->constrained('termos_entrega')->cascadeOnDelete();
            $table->foreignId('bem_patrimonial_id')->constrained('bens_patrimoniais')->restrictOnDelete();
            $table->foreignId('responsabilidade_bem_id')->nullable()->constrained('responsabilidade_bens')->nullOnDelete();
            $table->foreignId('transferencia_id')->nullable()->constrained('transferencias_bens')->nullOnDelete();
            $table->json('dados');
            $table->string('acessorios', 300)->nullable();
            $table->date('liberado_em')->nullable();
            $table->string('liberado_motivo', 20)->nullable();
            $table->string('estado_devolucao', 300)->nullable();
            $table->string('recebido_por', 150)->nullable();
            $table->timestamps();
        });

        // Um bem so pode estar em um termo ativo por vez: quem garante e o banco,
        // mesmo com duas pessoas emitindo ao mesmo tempo.
        DB::statement('CREATE UNIQUE INDEX termos_entrega_itens_bem_ativo_unique ON termos_entrega_itens (bem_patrimonial_id) WHERE liberado_em IS NULL');

        // A via assinada tem CPF e assinatura: fica no banco (e no backup dele),
        // nunca na pasta publica de arquivos.
        Schema::create('termos_entrega_arquivos', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('termo_id')->constrained('termos_entrega')->cascadeOnDelete();
            $table->string('nome_original', 255);
            $table->string('mime_type', 100);
            $table->unsignedInteger('tamanho_bytes');
            $table->longText('conteudo_base64');
            $table->foreignId('enviado_por')->nullable()->constrained('usuarios')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('termos_entrega_arquivos');
        Schema::dropIfExists('termos_entrega_itens');
        Schema::dropIfExists('termos_entrega');
        Schema::dropIfExists('termos_entrega_modelos');
    }
};
