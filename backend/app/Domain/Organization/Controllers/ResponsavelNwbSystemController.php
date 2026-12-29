<?php

namespace App\Domain\Organization\Controllers;

use App\Domain\Auth\Services\NwbAcessosService;
use App\Domain\Organization\Models\Responsavel;
use App\Domain\Organization\Resources\ResponsavelResource;
use App\Domain\Organization\Support\Cpf;
use App\Http\Controllers\Controller;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Validation\Rule;
use RuntimeException;

/**
 * Responsavel vindo do cadastro do NWB System: a pessoa e buscada la e, ao ser
 * escolhida, passa a existir aqui. Os dados sao os que o NWB System devolveu
 * na busca (guardados no servidor), nunca os que o navegador mandar.
 */
class ResponsavelNwbSystemController extends Controller
{
    private const MINUTOS_DA_BUSCA = 30;

    public function __construct(private readonly NwbAcessosService $acessos)
    {
    }

    /** POST para nome, CPF ou e-mail procurado nao ficar gravado em endereco. */
    public function buscar(Request $request): JsonResponse
    {
        $termo = trim($request->validate(['termo' => ['required', 'string', 'min:3', 'max:120']])['termo']);
        $empresaId = (int) $request->attributes->get('empresa_id');
        [$pessoas, $aviso] = $this->noNwbSystem($request, $termo);

        $vinculados = Responsavel::query()->with('departamento:id,nome')
            ->where('empresa_id', $empresaId)
            ->whereIn('nwb_cadastro_id', array_column($pessoas, 'id'))
            ->get();
        $daqui = $this->jaCadastrados($empresaId, $termo)->concat($vinculados)->unique('id')->values();

        return response()->json([
            'cadastrados' => ResponsavelResource::collection($daqui),
            'pessoas' => array_values(array_filter($pessoas, fn (array $p) => ! $vinculados->contains('nwb_cadastro_id', $p['id']))),
            'aviso' => $aviso,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $empresaId = (int) $request->attributes->get('empresa_id');
        $dados = $request->validate([
            'cadastro_id' => ['required', 'uuid'],
            'filial_id' => ['required', 'integer', Rule::exists('filiais', 'id')->where('empresa_id', $empresaId)],
            'departamento_id' => ['required', 'integer', Rule::exists('departamentos', 'id')
                ->where('empresa_id', $empresaId)
                ->where('filial_id', $request->input('filial_id'))],
        ]);

        $pessoa = Cache::get($this->chave($request, $dados['cadastro_id']));
        abort_if($pessoa === null, 422, 'A busca expirou. Procure a pessoa de novo.');

        $existente = $this->existente($empresaId, $pessoa);

        if ($existente === null) {
            try {
                $novo = Responsavel::query()->create([
                    'empresa_id' => $empresaId,
                    'filial_id' => $dados['filial_id'],
                    'departamento_id' => $dados['departamento_id'],
                    'nome' => mb_substr($pessoa['nome'], 0, 180),
                    'matricula' => ResponsavelController::gerarMatriculaAutomatica($empresaId),
                    'cpf' => $pessoa['cpf'],
                    'email' => $pessoa['email'],
                    'telefone' => $pessoa['telefone'],
                    'nwb_cadastro_id' => $pessoa['id'],
                    'status' => 'ativo',
                ]);

                return (new ResponsavelResource($novo->load('departamento:id,nome')))->response()->setStatusCode(201);
            } catch (UniqueConstraintViolationException) {
                // Dois toques no botao, ou outra pessoa cadastrando junto.
                $existente = $this->existente($empresaId, $pessoa);
                abort_if($existente === null, 409, 'Não foi possível cadastrar agora. Tente de novo.');
            }
        }

        abort_if($existente->status !== 'ativo', 422, "{$existente->nome} está inativo no NWB Asset. Reative em Movimentações › Responsáveis.");

        if ($existente->nwb_cadastro_id === null) {
            $existente->update(['nwb_cadastro_id' => $pessoa['id']]);
        }

        return (new ResponsavelResource($existente->load('departamento:id,nome')))->response()->setStatusCode(200);
    }

    private function existente(int $empresaId, array $pessoa): ?Responsavel
    {
        $daEmpresa = fn () => Responsavel::query()->where('empresa_id', $empresaId);

        return $daEmpresa()->where('nwb_cadastro_id', $pessoa['id'])->first()
            ?? ($pessoa['cpf'] === null ? null : $daEmpresa()
                ->whereNull('nwb_cadastro_id')
                ->whereRaw("regexp_replace(cpf, '\\D', '', 'g') = ?", [Cpf::digitos($pessoa['cpf'])])
                ->first());
    }

    private function jaCadastrados(int $empresaId, string $termo)
    {
        $query = Responsavel::query()->with('departamento:id,nome')->where('empresa_id', $empresaId)->where('status', 'ativo');

        if (Cpf::valido($termo)) {
            $query->whereRaw("regexp_replace(cpf, '\\D', '', 'g') = ?", [Cpf::digitos($termo)]);
        } elseif (str_contains($termo, '@')) {
            $query->whereRaw('lower(email) = ?', [mb_strtolower($termo)]);
        } elseif (preg_match('/^[\d\s().+\-]{8,}$/', $termo)) {
            $query->whereRaw("regexp_replace(telefone, '\\D', '', 'g') like ?", ['%'.substr(Cpf::digitos($termo), -8)]);
        } else {
            foreach (preg_split('/\s+/', $termo) as $parte) {
                $query->where('nome', 'ilike', '%'.addcslashes($parte, '%_\\').'%');
            }
        }

        return $query->orderBy('nome')->limit(10)->get();
    }

    /** @return array{0: list<array<string, mixed>>, 1: ?string} pessoas e aviso */
    private function noNwbSystem(Request $request, string $termo): array
    {
        $sub = (string) $request->user()->nwb_sub;

        if (! $this->acessos->configurado() || $sub === '') {
            return [[], 'Para buscar no NWB System, entre com a sua conta NWB ID.'];
        }

        try {
            $resposta = $this->acessos->buscarPessoas($sub, $termo);
        } catch (ConnectionException|RuntimeException $erro) {
            report($erro);

            return [[], 'O NWB System não respondeu agora. Tente de novo em instantes.'];
        }

        if ($resposta === null) {
            return [[], 'Só quem administra o NWB Asset no portal pode buscar no NWB System. Peça a um administrador.'];
        }

        // O CPF nunca vem do NWB System, e telefone ou e-mail podem faltar la; quando a busca
        // foi por um deles e achou uma pessoa so, o que foi digitado e dela.
        $unica = $resposta['total'] === 1;
        $pessoas = array_map(function (array $p) use ($termo, $unica): array {
            $final = Cpf::digitos((string) ($p['telefone_final'] ?? ''));
            $digitos = Cpf::digitos($termo);
            $ehTelefone = $final !== '' && preg_match('/^[\d\s().+\-]+$/', $termo) && strlen($digitos) >= 8 && str_ends_with($digitos, $final);

            $email = mb_strtolower(trim((string) ($p['email'] ?? '')));

            return [
                'id' => (string) $p['id'],
                'nome' => $this->nomeProprio((string) $p['nome_completo']),
                'campus' => $p['campus']['nome'] ?? null,
                'vinculos' => array_values(array_filter((array) ($p['vinculos'] ?? []), 'is_string')),
                'telefone_final' => $final !== '' ? $final : null,
                'cpf' => $unica && Cpf::valido($termo) && ! $ehTelefone ? Cpf::formatar($termo) : null,
                'telefone' => $this->telefone((string) ($p['telefone'] ?? '')) ?? ($unica && $ehTelefone && strlen($digitos) >= 10 ? mb_substr($termo, 0, 30) : null),
                'email' => filter_var($email, FILTER_VALIDATE_EMAIL) ? $email
                    : ($unica && filter_var($termo, FILTER_VALIDATE_EMAIL) ? mb_strtolower($termo) : null),
            ];
        }, $resposta['pessoas']);

        foreach ($pessoas as $pessoa) {
            Cache::put($this->chave($request, $pessoa['id']), $pessoa, now()->addMinutes(self::MINUTOS_DA_BUSCA));
        }

        return [
            array_map(fn (array $p) => [...array_diff_key($p, ['cpf' => 1]), 'com_cpf' => $p['cpf'] !== null], $pessoas),
            $resposta['total'] > count($pessoas) ? 'Mostrando '.count($pessoas).' de '.$resposta['total'].' pessoas. Digite também o sobrenome para diminuir a lista.' : null,
        ];
    }

    private function telefone(string $telefone): ?string
    {
        $digitos = Cpf::digitos($telefone);

        if (preg_match('/^(?:55)?(\d{2})(\d{4,5})(\d{4})$/', $digitos, $m)) {
            return "({$m[1]}) {$m[2]}-{$m[3]}";
        }

        return strlen($digitos) >= 8 ? mb_substr(trim($telefone), 0, 30) : null;
    }

    /** Muita gente esta la toda em minusculas ou maiusculas; o nome sai no termo. */
    private function nomeProprio(string $nome): string
    {
        $nome = trim((string) preg_replace('/\s+/u', ' ', $nome));

        if ($nome !== mb_strtolower($nome) && $nome !== mb_strtoupper($nome)) {
            return $nome;
        }

        return (string) preg_replace_callback('/ (D[aeo]s?|E) (?=\S)/u', fn ($m) => mb_strtolower($m[0]), mb_convert_case($nome, MB_CASE_TITLE));
    }

    private function chave(Request $request, string $cadastroId): string
    {
        return 'nwbsystem.pessoa.'.$request->user()->id.'.'.mb_strtolower($cadastroId);
    }
}
