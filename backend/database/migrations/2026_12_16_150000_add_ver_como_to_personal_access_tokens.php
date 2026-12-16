<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * "Ver como": o super admin testa o sistema com as permissoes de outro perfil.
 * Fica na sessao (token), nao na conta: vale so no aparelho em que foi ligado
 * e termina junto com a sessao.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('personal_access_tokens', function (Blueprint $table): void {
            $table->string('ver_como', 40)->nullable();
            $table->unsignedBigInteger('ver_como_empresa_id')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('personal_access_tokens', function (Blueprint $table): void {
            $table->dropColumn(['ver_como', 'ver_como_empresa_id']);
        });
    }
};
