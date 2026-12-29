<?php

namespace App\Domain\AssetMovements\Queries;

use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Organization\Models\Local;
use App\Domain\Organization\Models\Responsavel;
use Illuminate\Support\Collection;

/** O que as telas de termo e de transferencia oferecem para escolher. */
class OpcoesDeMovimentacaoQuery
{
    /** Bens em uso, dizendo com quem e onde estao e quais ja estao em termo. */
    public function bens(int $empresaId): Collection
    {
        return BemPatrimonial::query()
            ->with(['tipoProduto:id,nome', 'local:id,nome', 'departamento:id,nome', 'responsavel:id,nome', 'imagens', 'itemTermoAtivo.termo'])
            ->where('empresa_id', $empresaId)
            ->whereRaw("COALESCE(status_bem, '') <> 'baixado'")
            ->orderBy('numero_tombo')
            ->get()
            ->map(fn (BemPatrimonial $bem) => [
                'id' => $bem->id,
                'tombo' => $bem->numero_tombo,
                'nome' => $bem->nome,
                'detalhe' => implode(' ', array_filter([$bem->marca, $bem->modelo])),
                'serie' => $bem->numero_serie,
                'setor' => $bem->departamento?->nome,
                'local' => $bem->local?->nome,
                'local_id' => $bem->local_id,
                'responsavel' => $bem->responsavel?->nome,
                'responsavel_id' => $bem->responsavel_id,
                'foto' => $bem->imagens->first()?->url,
                'termo' => $bem->termoAtivo(),
            ]);
    }

    public function responsaveis(int $empresaId): Collection
    {
        return Responsavel::query()
            ->with('departamento:id,nome')
            ->where('empresa_id', $empresaId)
            ->where('status', 'ativo')
            ->orderBy('nome')
            ->get()
            ->map(fn (Responsavel $pessoa) => [
                'id' => $pessoa->id,
                'nome' => $pessoa->nome,
                'cargo' => $pessoa->cargo,
                'departamento' => $pessoa->departamento?->nome,
                'tem_cpf' => trim((string) $pessoa->cpf) !== '',
            ]);
    }

    public function locais(int $empresaId): Collection
    {
        return Local::query()
            ->with(['departamento:id,nome', 'unidadeAdministrativa:id,nome', 'filial:id,nome'])
            ->where('empresa_id', $empresaId)
            ->where('status', 'ativo')
            ->orderBy('nome')
            ->get()
            ->map(fn (Local $local) => [
                'id' => $local->id,
                'nome' => $local->nome,
                'filial_id' => $local->filial_id,
                'filial' => $local->filial?->nome,
                'unidade' => $local->unidadeAdministrativa?->nome,
                'departamento_id' => $local->departamento_id,
                'departamento' => $local->departamento?->nome,
            ]);
    }
}
