<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Bens, etiquetas e inventarios mostram a filial. Sem poder consulta-la,
 * Auditor e Operador viam "#1" no lugar do nome e a tela de etiquetas falhava.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['AUDITOR', 'OPERADOR_INVENTARIO'] as $perfil) {
            // Banco novo recebe os perfis pelo seeder; aqui so ajusta o que existe.
            if (DB::table('roles_permissoes')->where('role', $perfil)->exists()) {
                DB::table('roles_permissoes')->insertOrIgnore(['role' => $perfil, 'permissao' => 'filiais.visualizar']);
            }
        }
    }

    public function down(): void
    {
        DB::table('roles_permissoes')
            ->whereIn('role', ['AUDITOR', 'OPERADOR_INVENTARIO'])
            ->where('permissao', 'filiais.visualizar')
            ->delete();
    }
};
