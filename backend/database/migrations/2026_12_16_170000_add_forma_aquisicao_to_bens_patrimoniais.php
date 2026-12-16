<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Nem todo bem foi comprado. Doacao recebida entra no patrimonio pelo valor que
 * o bem tem, mas nao foi gasto: precisa aparecer separada nos totais.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bens_patrimoniais', function (Blueprint $table): void {
            $table->string('forma_aquisicao', 30)->default('COMPRA')->index();
            $table->string('doador', 180)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('bens_patrimoniais', function (Blueprint $table): void {
            $table->dropColumn(['forma_aquisicao', 'doador']);
        });
    }
};
