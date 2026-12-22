<?php

namespace App\Domain\AssetMovements\Models;

use App\Domain\Organization\Models\Responsavel;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TermoEntrega extends Model
{
    /** Impresso, esperando a assinatura. */
    public const EMITIDO = 'EMITIDO';

    public const ASSINADO = 'ASSINADO';

    /** Nenhum bem do termo continua com a pessoa. */
    public const ENCERRADO = 'ENCERRADO';

    public const CANCELADO = 'CANCELADO';

    protected $table = 'termos_entrega';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'data_entrega' => 'date',
            'uso_exclusivo' => 'boolean',
            'dados' => 'array',
            'assinado_em' => 'datetime',
            'cancelado_em' => 'datetime',
        ];
    }

    public function itens(): HasMany
    {
        return $this->hasMany(TermoEntregaItem::class, 'termo_id')->orderBy('id');
    }

    public function arquivos(): HasMany
    {
        return $this->hasMany(TermoEntregaArquivo::class, 'termo_id')
            ->select(['id', 'termo_id', 'nome_original', 'mime_type', 'tamanho_bytes', 'created_at'])
            ->orderBy('id');
    }

    public function responsavel(): BelongsTo
    {
        return $this->belongsTo(Responsavel::class, 'responsavel_id');
    }
}
