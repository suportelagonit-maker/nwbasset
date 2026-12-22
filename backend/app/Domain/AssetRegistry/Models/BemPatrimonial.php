<?php

namespace App\Domain\AssetRegistry\Models;

use App\Domain\AssetMovements\Models\BaixaBem;
use App\Domain\AssetMovements\Models\HistoricoLocalizacaoBem;
use App\Domain\AssetMovements\Models\ResponsabilidadeBem;
use App\Domain\AssetMovements\Models\TermoEntregaItem;
use App\Domain\AssetMovements\Models\TransferenciaBem;
use App\Domain\Depreciation\Models\DepreciacaoBem;
use App\Domain\Depreciation\Models\ParametroDepreciacaoBem;
use App\Domain\Inventory\Models\DivergenciaInventario;
use App\Domain\Inventory\Models\InventarioItem;
use App\Domain\Organization\Models\Departamento;
use App\Domain\Organization\Models\Empresa;
use App\Domain\Organization\Models\Filial;
use App\Domain\Organization\Models\Local;
use App\Domain\Organization\Models\Responsavel;
use App\Domain\Organization\Models\UnidadeAdministrativa;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class BemPatrimonial extends Model
{
    public const COMPRA = 'COMPRA';

    public const DOACAO_RECEBIDA = 'DOACAO_RECEBIDA';

    public const MOEDAS = ['BRL', 'USD', 'EUR', 'GBP', 'CAD', 'CHF', 'JPY', 'ARS'];

    protected $table = 'bens_patrimoniais';

    protected $attributes = [
        'forma_aquisicao' => self::COMPRA,
        'moeda' => 'BRL',
    ];

    protected $fillable = [
        'empresa_id',
        'filial_id',
        'unidade_administrativa_id',
        'departamento_id',
        'local_id',
        'responsavel_id',
        'numero_tombo',
        'numero_serie',
        'descricao',
        'categoria',
        'tipo_produto_id',
        'marca',
        'modelo',
        'data_aquisicao',
        'data_inicio_uso',
        'valor_aquisicao',
        'moeda',
        'valor_moeda',
        'cotacao',
        'valor_credito_icms',
        'data_credito_icms',
        'valor_residual',
        'vida_util_anos',
        'status_bem',
        'estado_conservacao',
        'conta_contabil',
        'centro_custo',
        'forma_aquisicao',
        'doador',
    ];

    protected function casts(): array
    {
        return [
            'data_aquisicao' => 'date',
            'data_inicio_uso' => 'date',
            'valor_aquisicao' => 'decimal:2',
            'valor_moeda' => 'decimal:2',
            'cotacao' => 'decimal:6',
            'valor_credito_icms' => 'decimal:2',
            'data_credito_icms' => 'date',
            'valor_residual' => 'decimal:2',
            'vida_util_anos' => 'integer',
        ];
    }

    protected static function booted(): void
    {
        static::deleting(function (self $bem): void {
            $bem->imagens()->get()->each->delete();
            $bem->documentos()->get()->each->delete();
        });
    }

    public function tipoProduto(): BelongsTo
    {
        return $this->belongsTo(TipoProduto::class, 'tipo_produto_id');
    }

    /**
     * Nome do bem nas telas: o produto escolhido no cadastro. A descricao e
     * texto livre (observacoes), so serve de nome quando nao ha produto.
     */
    public function getNomeAttribute(): string
    {
        return trim((string) $this->tipoProduto?->nome)
            ?: trim(strtok((string) $this->descricao, "\r\n") ?: '')
            ?: 'Bem sem nome';
    }

    public function empresa(): BelongsTo
    {
        return $this->belongsTo(Empresa::class, 'empresa_id');
    }

    public function filial(): BelongsTo
    {
        return $this->belongsTo(Filial::class, 'filial_id');
    }

    public function unidadeAdministrativa(): BelongsTo
    {
        return $this->belongsTo(UnidadeAdministrativa::class, 'unidade_administrativa_id');
    }

    public function departamento(): BelongsTo
    {
        return $this->belongsTo(Departamento::class, 'departamento_id');
    }

    public function local(): BelongsTo
    {
        return $this->belongsTo(Local::class, 'local_id');
    }

    public function responsavel(): BelongsTo
    {
        return $this->belongsTo(Responsavel::class, 'responsavel_id');
    }

    public function historicosLocalizacao(): HasMany
    {
        return $this->hasMany(HistoricoLocalizacaoBem::class, 'bem_patrimonial_id');
    }

    public function transferencias(): HasMany
    {
        return $this->hasMany(TransferenciaBem::class, 'bem_patrimonial_id');
    }

    public function baixas(): HasMany
    {
        return $this->hasMany(BaixaBem::class, 'bem_patrimonial_id');
    }

    public function responsabilidades(): HasMany
    {
        return $this->hasMany(ResponsabilidadeBem::class, 'bem_patrimonial_id');
    }

    public function itemTermoAtivo(): HasOne
    {
        return $this->hasOne(TermoEntregaItem::class, 'bem_patrimonial_id')->whereNull('liberado_em');
    }

    /** @return array{id: int, numero: string, status: string, responsavel: string}|null */
    public function termoAtivo(): ?array
    {
        $termo = $this->itemTermoAtivo?->termo;

        return $termo ? [
            'id' => $termo->id,
            'numero' => $termo->numero,
            'status' => $termo->status,
            'responsavel' => $termo->dados['responsavel']['nome'],
        ] : null;
    }

    public function depreciacoes(): HasMany
    {
        return $this->hasMany(DepreciacaoBem::class, 'bem_patrimonial_id');
    }

    public function parametrosDepreciacao(): HasMany
    {
        return $this->hasMany(ParametroDepreciacaoBem::class, 'bem_patrimonial_id')
            ->orderByDesc('ativo')
            ->orderByDesc('id');
    }

    public function inventarioItens(): HasMany
    {
        return $this->hasMany(InventarioItem::class, 'bem_patrimonial_id');
    }

    public function divergenciasInventario(): HasMany
    {
        return $this->hasMany(DivergenciaInventario::class, 'bem_patrimonial_id');
    }

    public function plaquetas(): HasMany
    {
        return $this->hasMany(PlaquetaPatrimonial::class, 'bem_patrimonial_id');
    }

    public function imagens(): HasMany
    {
        return $this->hasMany(BemPatrimonialImagem::class, 'bem_patrimonial_id')
            ->orderByDesc('principal')
            ->orderBy('ordem')
            ->orderBy('id');
    }

    public function documentos(): HasMany
    {
        return $this->hasMany(BemPatrimonialDocumento::class, 'bem_patrimonial_id')
            ->orderByDesc('id');
    }
}
