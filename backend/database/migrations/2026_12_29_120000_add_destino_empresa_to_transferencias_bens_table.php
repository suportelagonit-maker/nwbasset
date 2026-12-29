<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/** O bem pode ir para outra filial ou outra empresa. As antigas ficaram onde estavam. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transferencias_bens', function (Blueprint $table): void {
            $table->foreignId('destino_empresa_id')->nullable()->constrained('empresas')->cascadeOnDelete();
            $table->foreignId('destino_filial_id')->nullable()->constrained('filiais')->cascadeOnDelete();
            $table->index(['destino_empresa_id', 'bem_patrimonial_id'], 'idx_transf_destino_empresa_bem');
        });

        DB::table('transferencias_bens')->update([
            'destino_empresa_id' => DB::raw('empresa_id'),
            'destino_filial_id' => DB::raw('filial_id'),
        ]);

        Schema::table('transferencias_bens', function (Blueprint $table): void {
            $table->unsignedBigInteger('destino_empresa_id')->nullable(false)->change();
            $table->unsignedBigInteger('destino_filial_id')->nullable(false)->change();
        });
    }

    public function down(): void
    {
        Schema::table('transferencias_bens', function (Blueprint $table): void {
            $table->dropIndex('idx_transf_destino_empresa_bem');
            $table->dropConstrainedForeignId('destino_empresa_id');
            $table->dropConstrainedForeignId('destino_filial_id');
        });
    }
};
