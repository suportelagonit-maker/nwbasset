<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Pessoa do cadastro do NWB System: a mesma nunca entra duas vezes na empresa. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('responsaveis', function (Blueprint $table): void {
            $table->uuid('nwb_cadastro_id')->nullable();
            $table->unique(['empresa_id', 'nwb_cadastro_id']);
        });
    }

    public function down(): void
    {
        Schema::table('responsaveis', function (Blueprint $table): void {
            $table->dropUnique(['empresa_id', 'nwb_cadastro_id']);
            $table->dropColumn('nwb_cadastro_id');
        });
    }
};
