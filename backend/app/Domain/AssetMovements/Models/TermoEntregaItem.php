<?php

namespace App\Domain\AssetMovements\Models;

use App\Domain\AssetRegistry\Models\BemPatrimonial;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TermoEntregaItem extends Model
{
    public const DEVOLUCAO = 'DEVOLUCAO';

    public const TRANSFERENCIA = 'TRANSFERENCIA';

    public const BAIXA = 'BAIXA';

    public const CANCELAMENTO = 'CANCELAMENTO';

    protected $table = 'termos_entrega_itens';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['dados' => 'array', 'liberado_em' => 'date'];
    }

    public function termo(): BelongsTo
    {
        return $this->belongsTo(TermoEntrega::class, 'termo_id');
    }

    public function bem(): BelongsTo
    {
        return $this->belongsTo(BemPatrimonial::class, 'bem_patrimonial_id');
    }

    public function responsabilidade(): BelongsTo
    {
        return $this->belongsTo(ResponsabilidadeBem::class, 'responsabilidade_bem_id');
    }
}
