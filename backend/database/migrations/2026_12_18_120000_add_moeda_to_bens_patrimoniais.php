<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Bem comprado em outra moeda. O patrimonio e sempre somado em reais, entao
 * valor_aquisicao continua em reais; aqui fica a origem da conta.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bens_patrimoniais', function (Blueprint $table): void {
            $table->string('moeda', 3)->default('BRL');
            $table->decimal('valor_moeda', 15, 2)->nullable();
            $table->decimal('cotacao', 14, 6)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('bens_patrimoniais', function (Blueprint $table): void {
            $table->dropColumn(['moeda', 'valor_moeda', 'cotacao']);
        });
    }
};
