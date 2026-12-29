<?php

namespace App\Domain\AssetMovements\Models;

use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Organization\Models\Departamento;
use App\Domain\Organization\Models\Empresa;
use App\Domain\Organization\Models\Filial;
use App\Domain\Organization\Models\Local;
use App\Domain\Organization\Models\Responsavel;
use App\Domain\Organization\Models\UnidadeAdministrativa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TransferenciaBem extends Model
{
    /** Relacoes que descrevem de onde para onde o bem foi. */
    public const PARA_EXIBIR = [
        'bemPatrimonial.tipoProduto:id,nome',
        'empresa:id,nome_fantasia,razao_social,cnpj', 'filial:id,nome', 'origemDepartamento:id,nome', 'origemLocal:id,nome', 'origemResponsavel:id,nome',
        'destinoEmpresa:id,nome_fantasia,razao_social,cnpj', 'destinoFilial:id,nome', 'destinoDepartamento:id,nome', 'destinoLocal:id,nome', 'destinoResponsavel:id,nome',
    ];

    protected $table = 'transferencias_bens';

    protected $fillable = [
        'bem_patrimonial_id',
        'empresa_id',
        'filial_id',
        'origem_unidade_administrativa_id',
        'origem_departamento_id',
        'origem_local_id',
        'origem_responsavel_id',
        'destino_empresa_id',
        'destino_filial_id',
        'destino_unidade_administrativa_id',
        'destino_departamento_id',
        'destino_local_id',
        'destino_responsavel_id',
        'data_transferencia',
        'motivo',
        'observacoes',
    ];

    protected function casts(): array
    {
        return [
            'data_transferencia' => 'date',
        ];
    }

    public function bemPatrimonial(): BelongsTo
    {
        return $this->belongsTo(BemPatrimonial::class, 'bem_patrimonial_id');
    }

    public function empresa(): BelongsTo
    {
        return $this->belongsTo(Empresa::class, 'empresa_id');
    }

    public function filial(): BelongsTo
    {
        return $this->belongsTo(Filial::class, 'filial_id');
    }

    public function destinoEmpresa(): BelongsTo
    {
        return $this->belongsTo(Empresa::class, 'destino_empresa_id');
    }

    public function destinoFilial(): BelongsTo
    {
        return $this->belongsTo(Filial::class, 'destino_filial_id');
    }

    /** @return array<string, string|null> */
    public function origem(): array
    {
        return $this->lado($this->empresa, $this->filial, $this->origemDepartamento, $this->origemLocal, $this->origemResponsavel);
    }

    /** @return array<string, string|null> */
    public function destino(): array
    {
        return $this->lado($this->destinoEmpresa, $this->destinoFilial, $this->destinoDepartamento, $this->destinoLocal, $this->destinoResponsavel);
    }

    /** @return array<string, string|null> */
    private function lado(?Empresa $empresa, ?Filial $filial, ?Departamento $setor, ?Local $local, ?Responsavel $pessoa): array
    {
        return [
            'empresa' => $empresa?->nome_fantasia ?: $empresa?->razao_social,
            'cnpj' => $empresa?->cnpj,
            'filial' => $filial?->nome,
            'setor' => $setor?->nome,
            'local' => $local?->nome,
            'responsavel' => $pessoa?->nome,
        ];
    }

    public function mudaDeEmpresa(): bool
    {
        return (int) $this->destino_empresa_id !== (int) $this->empresa_id;
    }

    public function origemUnidadeAdministrativa(): BelongsTo
    {
        return $this->belongsTo(UnidadeAdministrativa::class, 'origem_unidade_administrativa_id');
    }

    public function origemDepartamento(): BelongsTo
    {
        return $this->belongsTo(Departamento::class, 'origem_departamento_id');
    }

    public function origemLocal(): BelongsTo
    {
        return $this->belongsTo(Local::class, 'origem_local_id');
    }

    public function origemResponsavel(): BelongsTo
    {
        return $this->belongsTo(Responsavel::class, 'origem_responsavel_id');
    }

    public function destinoUnidadeAdministrativa(): BelongsTo
    {
        return $this->belongsTo(UnidadeAdministrativa::class, 'destino_unidade_administrativa_id');
    }

    public function destinoDepartamento(): BelongsTo
    {
        return $this->belongsTo(Departamento::class, 'destino_departamento_id');
    }

    public function destinoLocal(): BelongsTo
    {
        return $this->belongsTo(Local::class, 'destino_local_id');
    }

    public function destinoResponsavel(): BelongsTo
    {
        return $this->belongsTo(Responsavel::class, 'destino_responsavel_id');
    }
}
