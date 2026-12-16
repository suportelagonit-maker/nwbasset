<?php

namespace App\Domain\Inventory\Models;

use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Auth\Models\Usuario;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DivergenciaInventario extends Model
{
    public const PENDENTE = 'PENDENTE';

    public const TRATADA = 'TRATADA';

    public const AUTOMATICA = 'AUTOMATICA';

    public const MANUAL = 'MANUAL';

    protected $table = 'divergencias_inventario';

    protected $attributes = [
        'situacao' => self::PENDENTE,
        'origem' => self::AUTOMATICA,
    ];

    protected $fillable = [
        'inventario_id',
        'bem_patrimonial_id',
        'tipo_divergencia',
        'descricao',
        'situacao',
        'origem',
        'tratativa',
        'tratada_em',
        'tratada_por',
    ];

    protected function casts(): array
    {
        return [
            'tratada_em' => 'datetime',
        ];
    }

    public function tratadaPor(): BelongsTo
    {
        return $this->belongsTo(Usuario::class, 'tratada_por');
    }

    public function inventario(): BelongsTo
    {
        return $this->belongsTo(Inventario::class, 'inventario_id');
    }

    public function bemPatrimonial(): BelongsTo
    {
        return $this->belongsTo(BemPatrimonial::class, 'bem_patrimonial_id');
    }
}
