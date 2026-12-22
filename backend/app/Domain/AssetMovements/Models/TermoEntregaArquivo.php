<?php

namespace App\Domain\AssetMovements\Models;

use Illuminate\Database\Eloquent\Model;

class TermoEntregaArquivo extends Model
{
    protected $table = 'termos_entrega_arquivos';

    protected $guarded = ['id'];

    protected $hidden = ['conteudo_base64'];
}
