<?php

namespace App\Domain\AssetMovements\Services;

use App\Domain\AssetMovements\Models\TermoEntrega;
use Illuminate\Http\Exceptions\HttpResponseException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Assinatura do termo no celular de quem recebe, sem login.
 *
 * O link e secreto, vale por pouco tempo e ainda pede o CPF. Junto da
 * assinatura ficam data, IP, aparelho e o resumo do documento, que mostra se
 * alguma coisa mudou depois.
 */
class AssinaturaTermoService
{
    public const DECLARACAO = 'Li o termo, recebi os bens relacionados e concordo em assinar de forma eletrônica, com o mesmo valor da assinatura em papel.';

    private const HORAS_PARA_ASSINAR = 24;

    private const DIAS_PARA_CONSULTAR = 30;

    private const MAXIMO_DE_TENTATIVAS = 5;

    public function __construct(private readonly TermoEntregaService $termos)
    {
    }

    /** Cada link novo invalida o anterior. */
    public function gerarLink(TermoEntrega $termo): string
    {
        if ($termo->status !== TermoEntrega::EMITIDO) {
            throw ValidationException::withMessages(['termo' => 'Este termo não está esperando assinatura.']);
        }

        $codigo = Str::random(48);
        $termo->update([
            'link_hash' => hash('sha256', $codigo),
            'link_expira_em' => now()->addHours(self::HORAS_PARA_ASSINAR),
            'link_tentativas' => 0,
        ]);

        return $codigo;
    }

    public function localizar(string $codigo): TermoEntrega
    {
        $termo = TermoEntrega::query()->where('link_hash', hash('sha256', $codigo))->first();

        if ($termo === null || $termo->status === TermoEntrega::CANCELADO || $termo->link_expira_em?->isPast()) {
            $this->recusar('Este link não vale mais. Peça um novo a quem está entregando os bens.', 410);
        }

        return $termo;
    }

    /** Quem tem o link ainda precisa saber o CPF da pessoa. Sem CPF no cadastro, ela informa o dela. */
    public function conferirCpf(TermoEntrega $termo, string $cpf): string
    {
        $cpf = (string) preg_replace('/\D/', '', $cpf);
        $esperado = (string) preg_replace('/\D/', '', (string) $termo->cpfDoResponsavel());

        if (! $this->cpfValido($cpf) && $cpf !== $esperado) {
            throw ValidationException::withMessages(['cpf' => 'Confira o CPF: os números não formam um CPF válido.']);
        }

        if ($esperado === '' || hash_equals($esperado, $cpf)) {
            return $cpf;
        }

        $termo->increment('link_tentativas');

        if ($termo->link_tentativas >= self::MAXIMO_DE_TENTATIVAS) {
            $termo->update(['link_hash' => null, 'link_expira_em' => null]);
            $this->recusar('Muitas tentativas com o CPF errado. Peça um novo link a quem está entregando os bens.', 410);
        }

        throw ValidationException::withMessages(['cpf' => 'Este CPF não é o de quem vai receber os bens. Confira os números.']);
    }

    public function assinar(TermoEntrega $termo, string $cpf, string $imagem, Request $request): TermoEntrega
    {
        $this->garantirImagem($imagem);

        return DB::transaction(function () use ($termo, $cpf, $imagem, $request): TermoEntrega {
            $termo = TermoEntrega::query()->lockForUpdate()->findOrFail($termo->id);

            if ($termo->status !== TermoEntrega::EMITIDO) {
                throw ValidationException::withMessages(['assinatura' => 'Este termo já foi assinado.']);
            }

            $dados = $termo->dados;
            $conferido = (bool) $termo->cpfDoResponsavel();
            $dados['responsavel']['cpf'] = $cpf;
            $agora = now();
            $assinatura = [
                'em' => $agora->toIso8601String(),
                'cpf' => $cpf,
                'cpf_conferido' => $conferido,
                'ip' => $request->ip(),
                'aparelho' => mb_substr((string) $request->userAgent(), 0, 300),
                'declaracao' => self::DECLARACAO,
            ];

            $termo->fill(['dados' => $dados, 'assinatura_imagem' => $imagem]);
            $termo->assinatura = $assinatura + ['codigo' => $this->resumo($termo, $assinatura)];
            $termo->link_expira_em = $agora->copy()->addDays(self::DIAS_PARA_CONSULTAR);
            $termo->link_tentativas = 0;
            $termo->save();
            $this->termos->concluirEntrega($termo, ['forma' => 'celular', 'ip' => $request->ip()]);

            return $termo->fresh();
        });
    }

    /** O documento guardado ainda e o que foi assinado? */
    public function integro(TermoEntrega $termo): bool
    {
        $assinatura = $termo->assinatura;
        $codigo = $assinatura['codigo'] ?? '';
        unset($assinatura['codigo']);

        return hash_equals((string) $codigo, $this->resumo($termo, $assinatura));
    }

    /** @param array<string, mixed> $assinatura */
    private function resumo(TermoEntrega $termo, array $assinatura): string
    {
        $conteudo = [
            'numero' => $termo->numero,
            'data_entrega' => $termo->data_entrega->toDateString(),
            'uso' => [(bool) $termo->uso_exclusivo, $termo->uso_descricao, $termo->observacoes],
            'texto' => $termo->texto,
            'dados' => $termo->dados,
            'itens' => $termo->itens()->get()->map(fn ($item) => [$item->dados, $item->acessorios])->all(),
            'assinatura' => $assinatura,
            'imagem' => hash('sha256', (string) $termo->assinatura_imagem),
        ];

        return hash('sha256', (string) json_encode($this->ordenar($conteudo), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    }

    /** O banco nao garante a ordem das chaves do JSON; o resumo precisa ser sempre o mesmo. */
    private function ordenar(mixed $valor): mixed
    {
        if (! is_array($valor)) {
            return $valor;
        }

        if (! array_is_list($valor)) {
            ksort($valor);
        }

        return array_map(fn ($item) => $this->ordenar($item), $valor);
    }

    private function garantirImagem(string $imagem): void
    {
        $bytes = str_starts_with($imagem, 'data:image/png;base64,') ? base64_decode(substr($imagem, 22), true) : false;
        $tamanho = $bytes ? @getimagesizefromstring($bytes) : false;

        if (! $tamanho || $tamanho[2] !== IMAGETYPE_PNG || $tamanho[0] > 2400 || $tamanho[1] > 1600 || strlen($bytes) > 400 * 1024) {
            throw ValidationException::withMessages(['assinatura' => 'Não foi possível ler a assinatura. Limpe e assine de novo.']);
        }
    }

    private function cpfValido(string $cpf): bool
    {
        if (strlen($cpf) !== 11 || preg_match('/^(\d)\1{10}$/', $cpf)) {
            return false;
        }

        foreach ([9, 10] as $posicao) {
            $soma = 0;

            for ($i = 0; $i < $posicao; $i++) {
                $soma += (int) $cpf[$i] * ($posicao + 1 - $i);
            }

            if ((int) $cpf[$posicao] !== ($soma * 10) % 11 % 10) {
                return false;
            }
        }

        return true;
    }

    private function recusar(string $mensagem, int $codigo): never
    {
        throw new HttpResponseException(response()->json(['message' => $mensagem], $codigo));
    }
}
