<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Assinatura do termo pelo celular: link com prazo e as provas de quem assinou. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('termos_entrega', function (Blueprint $table): void {
            // So o resumo do codigo: quem ler o banco nao consegue montar o link.
            $table->char('link_hash', 64)->nullable()->unique();
            $table->timestamp('link_expira_em')->nullable();
            $table->unsignedSmallInteger('link_tentativas')->default(0);
            $table->json('assinatura')->nullable();
            $table->text('assinatura_imagem')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('termos_entrega', function (Blueprint $table): void {
            $table->dropColumn(['link_hash', 'link_expira_em', 'link_tentativas', 'assinatura', 'assinatura_imagem']);
        });
    }
};
