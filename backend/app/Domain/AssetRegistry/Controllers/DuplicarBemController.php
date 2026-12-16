<?php

namespace App\Domain\AssetRegistry\Controllers;

use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\AssetRegistry\Models\PlaquetaPatrimonial;
use App\Domain\AssetRegistry\Resources\BemPatrimonialResource;
use App\Domain\AssetRegistry\Services\PlaquetaPatrimonialService;
use App\Domain\Audit\Services\LogOperacaoPatrimonialService;
use App\Domain\Depreciation\Services\DepreciacaoService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Cria outras pecas iguais a uma ja cadastrada: tudo e copiado, menos a
 * etiqueta e o numero de serie, que sao de cada peca.
 */
class DuplicarBemController extends Controller
{
    public function __construct(
        private readonly PlaquetaPatrimonialService $plaquetas,
        private readonly DepreciacaoService $depreciacao,
        private readonly LogOperacaoPatrimonialService $log,
    ) {
    }

    public function __invoke(Request $request, BemPatrimonial $bem): JsonResponse
    {
        $this->empresaContext()->garantirModelDaEmpresa($bem);
        abort_if($bem->status_bem === 'baixado', 422, 'Este bem já teve baixa. Duplique um bem que continua no patrimônio.');

        $dados = $request->validate([
            'copias' => ['required', 'array', 'min:1', 'max:20'],
            'copias.*.numero_tombo' => ['required', 'string', 'max:60', 'distinct'],
            'copias.*.numero_serie' => ['nullable', 'string', 'max:120', 'distinct:ignore_case'],
            'copiar_fotos' => ['sometimes', 'boolean'],
            'copiar_documentos' => ['sometimes', 'boolean'],
        ], [
            'copias.*.numero_tombo.required' => 'Escolha a etiqueta de cada cópia.',
            'copias.*.numero_tombo.distinct' => 'A mesma etiqueta foi usada em duas cópias.',
            'copias.*.numero_serie.distinct' => 'O mesmo número de série foi usado em duas cópias.',
        ]);

        $arquivos = [];

        try {
            $criados = DB::transaction(function () use ($bem, $dados, $request, &$arquivos): array {
                $bem->load(['imagens', 'documentos']);
                $criados = [];

                foreach ($dados['copias'] as $copia) {
                    $plaqueta = $this->plaquetaLivre($bem, $copia['numero_tombo']);
                    $serie = trim((string) ($copia['numero_serie'] ?? '')) ?: null;
                    $this->garantirSerieNova($bem, $serie);

                    $novo = $bem->replicate(['valor_credito_icms', 'data_credito_icms']);
                    $novo->fill([
                        'numero_tombo' => $plaqueta->numero_plaqueta ?? $plaqueta->codigo_plaqueta,
                        'numero_serie' => $serie,
                        // A placa tambem e de cada veiculo.
                        'descricao' => preg_replace('/^Placa do veiculo:.*\R?/mu', '', (string) $bem->descricao),
                        'status_bem' => 'ativo',
                    ])->save();

                    $this->plaquetas->vincularPlaquetaExistente([
                        'empresa_id' => $novo->empresa_id,
                        'bem_patrimonial_id' => $novo->id,
                        'plaqueta_id' => $plaqueta->id,
                    ]);

                    if ($request->boolean('copiar_fotos', true)) {
                        $this->copiarArquivos($bem->imagens, $novo, '', $arquivos);
                    }

                    if ($request->boolean('copiar_documentos', true)) {
                        $this->copiarArquivos($bem->documentos, $novo, '/documentos', $arquivos);
                    }

                    $this->depreciacao->herdarRegraDepreciacaoParaBem($novo, (int) $request->user()->id);
                    $this->log->registrar('CADASTRO_BEM', $novo, $novo->empresa_id, [], [...$novo->toArray(), 'duplicado_de' => $bem->numero_tombo]);
                    $criados[] = $novo->load(['imagens', 'documentos']);
                }

                return $criados;
            });
        } catch (Throwable $erro) {
            // O banco desfaz sozinho; os arquivos ja copiados, nao.
            Storage::disk('public')->delete($arquivos);

            throw $erro;
        }

        return response()->json(['data' => BemPatrimonialResource::collection(collect($criados))], 201);
    }

    private function plaquetaLivre(BemPatrimonial $bem, string $numero): PlaquetaPatrimonial
    {
        $numero = trim($numero);
        $plaqueta = PlaquetaPatrimonial::query()
            ->where('empresa_id', $bem->empresa_id)
            ->whereNull('bem_patrimonial_id')
            ->where(fn ($q) => $q->where('numero_plaqueta', $numero)->orWhere('codigo_plaqueta', $numero))
            ->lockForUpdate()
            ->orderBy('id')
            ->first();

        $emUso = BemPatrimonial::query()->where('empresa_id', $bem->empresa_id)->where('numero_tombo', $numero)->exists();

        if ($plaqueta === null || $emUso) {
            throw ValidationException::withMessages(['copias' => $emUso
                ? "A etiqueta {$numero} já está em outro bem."
                : "A etiqueta {$numero} não está cadastrada ou já foi usada. Registre em Plaquetas / QR Code."]);
        }

        return $plaqueta;
    }

    private function garantirSerieNova(BemPatrimonial $bem, ?string $serie): void
    {
        if ($serie === null) {
            return;
        }

        $dono = BemPatrimonial::query()
            ->where('empresa_id', $bem->empresa_id)
            ->whereRaw('lower(trim(numero_serie)) = ?', [mb_strtolower($serie)])
            ->value('numero_tombo');

        if ($dono !== null) {
            throw ValidationException::withMessages(['copias' => "O número de série {$serie} já está no bem {$dono}."]);
        }
    }

    /** Cada bem tem o seu arquivo: apagar a foto de um nao pode apagar a do outro. */
    private function copiarArquivos(iterable $anexos, BemPatrimonial $novo, string $pasta, array &$arquivos): void
    {
        $disco = Storage::disk('public');

        foreach ($anexos as $anexo) {
            if (! $disco->exists($anexo->caminho_arquivo)) {
                continue;
            }

            $destino = sprintf('bens/%d/%d%s/%s', $novo->empresa_id, $novo->id, $pasta, Str::uuid().'.'.pathinfo($anexo->caminho_arquivo, PATHINFO_EXTENSION));
            $arquivos[] = $destino;

            if (! $disco->copy($anexo->caminho_arquivo, $destino)) {
                throw ValidationException::withMessages(['copias' => 'Não foi possível copiar os anexos. Tente de novo.']);
            }

            $anexo->replicate()->fill(['bem_patrimonial_id' => $novo->id, 'filial_id' => $novo->filial_id, 'caminho_arquivo' => $destino])->save();
        }
    }
}
