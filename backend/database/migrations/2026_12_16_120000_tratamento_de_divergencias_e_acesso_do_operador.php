<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * 1. Divergencia de inventario passa a ter situacao: sem isso nao havia como
 *    dizer que ela ja foi resolvida, e o painel nao tinha o que contar.
 * 2. O operador de inventario precisa consultar locais e responsaveis para
 *    contar em campo, e essas listas exigem bens.visualizar.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('divergencias_inventario', function (Blueprint $table): void {
            $table->string('situacao', 20)->default('PENDENTE')->index();
            $table->string('origem', 20)->default('AUTOMATICA');
            $table->text('tratativa')->nullable();
            $table->timestamp('tratada_em')->nullable();
            $table->foreignId('tratada_por')->nullable()->constrained('usuarios')->nullOnDelete();
        });

        // Banco novo recebe os perfis pelo seeder; aqui so ajusta o que ja existe.
        if (DB::table('roles_permissoes')->where('role', 'OPERADOR_INVENTARIO')->exists()
            && ! DB::table('roles_permissoes')->where('role', 'OPERADOR_INVENTARIO')->where('permissao', 'bens.visualizar')->exists()) {
            DB::table('roles_permissoes')->insert([
                'role' => 'OPERADOR_INVENTARIO',
                'permissao' => 'bens.visualizar',
            ]);
        }
    }

    public function down(): void
    {
        Schema::table('divergencias_inventario', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('tratada_por');
            $table->dropColumn(['situacao', 'origem', 'tratativa', 'tratada_em']);
        });
    }
};
