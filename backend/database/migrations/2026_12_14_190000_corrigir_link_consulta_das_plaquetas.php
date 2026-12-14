<?php

use App\Domain\AssetRegistry\Services\PlaquetaPatrimonialService;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * As plaquetas foram geradas com o link de consulta em http://localhost:3000
 * (ou :5001): o FRONTEND_URL nao existia em producao. Esse link vai no codigo
 * de barras e no QR da etiqueta impressa, entao nenhuma etiqueta abria o bem
 * no celular. Regera o link com o endereco publico atual (config app.frontend_url).
 *
 * A leitura no inventario nao dependia disso (o sistema extrai o ?codigo= do
 * link), por isso etiqueta ja impressa continua sendo contada; mas, para
 * abrir a consulta pelo celular, ela precisa ser reimpressa.
 */
return new class extends Migration
{
    public function up(): void
    {
        $servico = app(PlaquetaPatrimonialService::class);

        DB::table('plaquetas_patrimoniais')
            ->whereNotNull('codigo_barras_conteudo')
            ->orderBy('id')
            ->each(function (object $plaqueta) use ($servico): void {
                $link = $servico->gerarLinkConsulta((string) $plaqueta->codigo_barras_conteudo);

                DB::table('plaquetas_patrimoniais')
                    ->where('id', $plaqueta->id)
                    ->update(['link_consulta' => $link, 'qr_code_conteudo' => $link]);
            });
    }

    public function down(): void
    {
        // Sem volta: o endereco antigo (localhost) nunca funcionou.
    }
};
