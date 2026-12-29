<?php

namespace App\Domain\AssetMovements\Services;

use App\Domain\AssetMovements\Models\ResponsabilidadeBem;
use App\Domain\AssetMovements\Models\TermoEntrega;
use App\Domain\AssetMovements\Models\TermoEntregaArquivo;
use App\Domain\AssetMovements\Models\TermoEntregaItem;
use App\Domain\AssetMovements\Models\TransferenciaBem;
use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Audit\Services\LogOperacaoPatrimonialService;
use App\Domain\Organization\Models\Empresa;
use App\Domain\Organization\Models\Responsavel;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Termo de responsabilidade pela guarda e uso de bens.
 *
 * Um bem fica em um termo por vez. Ele so volta a ficar disponivel quando e
 * devolvido, transferido para outra pessoa, baixado, ou se o termo for
 * cancelado antes da assinatura.
 */
class TermoEntregaService
{
    public function __construct(private readonly LogOperacaoPatrimonialService $log)
    {
    }

    public function textoDaEmpresa(int $empresaId): string
    {
        return DB::table('termos_entrega_modelos')->where('empresa_id', $empresaId)->value('texto')
            ?? (string) config('termo_entrega.texto');
    }

    /** @param array<string, mixed> $dados */
    public function emitir(int $empresaId, array $dados, ?int $usuarioId): TermoEntrega
    {
        return DB::transaction(function () use ($empresaId, $dados, $usuarioId): TermoEntrega {
            // A trava na empresa tambem garante a sequencia do numero.
            $empresa = Empresa::query()->lockForUpdate()->findOrFail($empresaId);
            $responsavel = Responsavel::query()->with(['departamento:id,nome', 'filial:id,nome'])
                ->where('empresa_id', $empresaId)->findOrFail($dados['responsavel_id']);
            $acessorios = collect($dados['itens'])->pluck('acessorios', 'bem_patrimonial_id');
            $bens = BemPatrimonial::query()
                ->with(['tipoProduto:id,nome', 'local:id,nome', 'departamento:id,nome', 'itemTermoAtivo.termo'])
                ->where('empresa_id', $empresaId)
                ->whereIn('id', $acessorios->keys())
                ->orderBy('numero_tombo')
                ->lockForUpdate()
                ->get();

            $this->garantirDisponiveis($bens, $acessorios->count());

            $termo = TermoEntrega::query()->create([
                'empresa_id' => $empresaId,
                'responsavel_id' => $responsavel->id,
                'numero' => $this->proximoNumero($empresaId),
                'status' => TermoEntrega::EMITIDO,
                'data_entrega' => $dados['data_entrega'],
                'uso_exclusivo' => $dados['uso_exclusivo'],
                'uso_descricao' => $dados['uso_exclusivo'] ? null : $dados['uso_descricao'],
                'observacoes' => $dados['observacoes'] ?? null,
                'texto' => str_replace('{empresa}', $empresa->razao_social ?: $empresa->nome_fantasia, $this->textoDaEmpresa($empresaId)),
                'dados' => [
                    'empresa' => ['nome' => $empresa->razao_social ?: $empresa->nome_fantasia, 'fantasia' => $empresa->nome_fantasia, 'cnpj' => $empresa->cnpj],
                    'responsavel' => [
                        'nome' => $responsavel->nome,
                        'cpf' => $responsavel->cpf,
                        'cargo' => $responsavel->cargo,
                        'departamento' => $responsavel->departamento?->nome,
                        'filial' => $responsavel->filial?->nome,
                        'telefone' => $responsavel->telefone,
                    ],
                ],
                'criado_por' => $usuarioId,
            ]);

            foreach ($bens as $bem) {
                $termo->itens()->create([
                    'bem_patrimonial_id' => $bem->id,
                    'acessorios' => $acessorios[$bem->id] ?: null,
                    'dados' => [
                        'tombo' => $bem->numero_tombo,
                        'nome' => $bem->nome,
                        'tipo' => $bem->categoria,
                        'marca' => $bem->marca,
                        'modelo' => $bem->modelo,
                        'serie' => $bem->numero_serie,
                        'setor' => $bem->departamento?->nome,
                        'local' => $bem->local?->nome,
                        'estado' => $bem->estado_conservacao,
                        'transferencia' => $this->transferenciaADescrever($bem, $responsavel),
                    ],
                ]);
            }

            $this->registrarNaTrilha('TERMO_EMITIDO', $termo, ['bens' => $bens->pluck('numero_tombo')->all()]);

            return $termo;
        });
    }

    /**
     * O bem chegou a esta pessoa por transferencia? O termo diz de onde veio.
     * Cada transferencia entra uma vez: termo seguinte ja e entrega comum.
     *
     * @return array<string, mixed>|null
     */
    private function transferenciaADescrever(BemPatrimonial $bem, Responsavel $responsavel): ?array
    {
        $ultima = TransferenciaBem::query()
            ->with(TransferenciaBem::PARA_EXIBIR)
            ->where('bem_patrimonial_id', $bem->id)
            ->orderByDesc('data_transferencia')
            ->orderByDesc('id')
            ->first();

        if ($ultima === null
            || (int) $ultima->destino_empresa_id !== (int) $bem->empresa_id
            || (int) $ultima->destino_local_id !== (int) $bem->local_id
            || ! in_array($ultima->destino_responsavel_id, [null, $responsavel->id], true)) {
            return null;
        }

        $jaDescrita = TermoEntregaItem::query()
            ->where('bem_patrimonial_id', $bem->id)
            ->where('created_at', '>=', $ultima->created_at)
            ->where(fn ($consulta) => $consulta->whereNull('transferencia_id')->orWhere('transferencia_id', '<>', $ultima->id))
            ->whereHas('termo', fn ($consulta) => $consulta->where('status', '<>', TermoEntrega::CANCELADO))
            ->exists();

        return $jaDescrita ? null : [
            'id' => $ultima->id,
            'data' => $ultima->data_transferencia->toDateString(),
            'motivo' => $ultima->motivo,
            'de' => $ultima->origem(),
            'para' => ['responsavel' => $responsavel->nome] + $ultima->destino(),
        ];
    }

    /** Guarda a via assinada. Na primeira, os bens passam para o nome da pessoa. */
    public function anexarAssinado(TermoEntrega $termo, UploadedFile $arquivo, ?int $usuarioId): void
    {
        DB::transaction(function () use ($termo, $arquivo, $usuarioId): void {
            $termo = $this->travar($termo);

            if ($termo->status === TermoEntrega::CANCELADO) {
                throw ValidationException::withMessages(['arquivo' => 'Este termo foi cancelado.']);
            }

            TermoEntregaArquivo::query()->create([
                'termo_id' => $termo->id,
                'nome_original' => mb_substr($arquivo->getClientOriginalName(), 0, 255),
                'mime_type' => (string) $arquivo->getMimeType(),
                'tamanho_bytes' => (int) $arquivo->getSize(),
                'conteudo_base64' => base64_encode((string) $arquivo->get()),
                'enviado_por' => $usuarioId,
            ]);

            if ($termo->status !== TermoEntrega::EMITIDO) {
                return;
            }

            // Assinou no papel: o link do celular deixa de valer.
            $termo->update(['link_hash' => null, 'link_expira_em' => null]);
            $this->concluirEntrega($termo, ['forma' => 'papel']);
        });
    }

    /**
     * Termo assinado, no papel ou no celular: os bens passam para a pessoa.
     *
     * @param array<string, mixed> $comoFoi
     */
    public function concluirEntrega(TermoEntrega $termo, array $comoFoi): void
    {
        foreach ($termo->itens()->whereNull('liberado_em')->with('bem')->get() as $item) {
            $this->entregar($termo, $item);
        }

        $termo->update(['status' => TermoEntrega::ASSINADO, 'assinado_em' => now()]);
        $this->registrarNaTrilha('TERMO_ASSINADO', $termo, $comoFoi);
    }

    /** @param array<string, mixed> $dados */
    public function devolver(TermoEntrega $termo, array $dados): void
    {
        DB::transaction(function () use ($termo, $dados): void {
            $termo = $this->travar($termo);

            if ($termo->status !== TermoEntrega::ASSINADO) {
                throw ValidationException::withMessages(['itens' => 'A devolução só vale para termo assinado. Se o bem não foi entregue, cancele o termo.']);
            }

            if ($dados['data_devolucao'] < $termo->data_entrega->toDateString()) {
                throw ValidationException::withMessages(['data_devolucao' => 'A devolução não pode ser antes da entrega.']);
            }

            $estados = collect($dados['itens'])->pluck('estado', 'id');
            $itens = $termo->itens()->whereNull('liberado_em')->whereIn('id', $estados->keys())->with('bem')->get();

            if ($itens->count() !== $estados->count()) {
                throw ValidationException::withMessages(['itens' => 'Um dos bens escolhidos não está mais neste termo. Atualize a tela.']);
            }

            foreach ($itens as $item) {
                $this->liberar($item, TermoEntregaItem::DEVOLUCAO, $dados['data_devolucao'], [
                    'estado_devolucao' => $estados[$item->id],
                    'recebido_por' => $dados['recebido_por'],
                ]);

                if ((int) $item->bem->responsavel_id === (int) $termo->responsavel_id) {
                    $item->bem->update(['responsavel_id' => null]);
                }
            }

            $this->registrarNaTrilha('TERMO_DEVOLUCAO', $termo, ['bens' => $itens->map(fn ($item) => $item->dados['tombo'])->all()]);
        });
    }

    public function cancelar(TermoEntrega $termo, string $motivo): void
    {
        DB::transaction(function () use ($termo, $motivo): void {
            $termo = $this->travar($termo);

            if ($termo->status !== TermoEntrega::EMITIDO) {
                throw ValidationException::withMessages(['motivo' => 'Só dá para cancelar termo que ainda não foi assinado. Para tirar um bem de um termo assinado, registre a devolução.']);
            }

            $termo->itens()->whereNull('liberado_em')->update([
                'liberado_em' => now()->toDateString(),
                'liberado_motivo' => TermoEntregaItem::CANCELAMENTO,
            ]);
            $termo->update(['status' => TermoEntrega::CANCELADO, 'cancelado_em' => now(), 'motivo_cancelamento' => $motivo]);
            $this->registrarNaTrilha('TERMO_CANCELADO', $termo, ['motivo' => $motivo]);
        });
    }

    public function itemAtivo(int $bemId): ?TermoEntregaItem
    {
        return TermoEntregaItem::query()->with('termo')->where('bem_patrimonial_id', $bemId)->whereNull('liberado_em')->first();
    }

    /** O responsavel de um bem em termo ativo so muda pela transferencia ou pela devolucao. */
    public function garantirForaDeTermo(int $bemId, string $campo, string $saida = 'Para mudar o responsável, registre a transferência ou a devolução.'): void
    {
        $item = $this->itemAtivo($bemId);

        if ($item !== null) {
            throw ValidationException::withMessages([$campo => sprintf(
                'O bem está no termo %s, com %s. %s',
                $item->termo->numero,
                $item->termo->dados['responsavel']['nome'],
                $saida,
            )]);
        }
    }

    /** Depois da transferencia: se o bem mudou de pessoa, sai do termo da anterior. */
    public function aoTransferir(BemPatrimonial $bem, int $transferenciaId, string $data, bool $mudaResponsavel): void
    {
        $item = $this->itemAtivo($bem->id);

        if ($item === null || ! $mudaResponsavel || (int) $bem->responsavel_id === (int) $item->termo->responsavel_id) {
            return;
        }

        if ($item->termo->status === TermoEntrega::EMITIDO) {
            throw ValidationException::withMessages(['bem_patrimonial_id' => sprintf(
                'O bem está no termo %s, que ainda não foi assinado. Anexe a via assinada ou cancele o termo antes de transferir.',
                $item->termo->numero,
            )]);
        }

        $this->liberar($item, TermoEntregaItem::TRANSFERENCIA, $data, ['transferencia_id' => $transferenciaId]);
    }

    /** Transferencia ou baixa desfeita: o bem volta ao termo em que estava. */
    public function aoDesfazer(BemPatrimonial $bem, string $motivo, ?int $transferenciaId = null): void
    {
        $item = TermoEntregaItem::query()
            ->with('termo')
            ->where('bem_patrimonial_id', $bem->id)
            ->where('liberado_motivo', $motivo)
            ->when($transferenciaId !== null, fn ($consulta) => $consulta->where('transferencia_id', $transferenciaId))
            ->orderByDesc('liberado_em')
            ->orderByDesc('id')
            ->first();

        if ($item === null) {
            return;
        }

        if ($this->itemAtivo($bem->id) !== null) {
            $this->garantirForaDeTermo($bem->id, 'bem_patrimonial_id');
        }

        $item->update(['liberado_em' => null, 'liberado_motivo' => null, 'transferencia_id' => null]);
        $item->responsabilidade?->update(['data_fim' => null]);
        $item->termo->update(['status' => $item->termo->assinado_em ? TermoEntrega::ASSINADO : TermoEntrega::EMITIDO]);
    }

    public function aoBaixar(BemPatrimonial $bem, string $data): void
    {
        $item = $this->itemAtivo($bem->id);

        if ($item !== null) {
            $this->liberar($item, TermoEntregaItem::BAIXA, $data);
        }
    }

    /** @param array<string, mixed> $extras */
    private function liberar(TermoEntregaItem $item, string $motivo, string $data, array $extras = []): void
    {
        $data = Carbon::parse($data)->toDateString();
        $item->update(['liberado_em' => $data, 'liberado_motivo' => $motivo] + $extras);

        if ($item->responsabilidade) {
            $item->responsabilidade->update(['data_fim' => max($data, $item->responsabilidade->data_inicio->toDateString())]);
        }

        $termo = $item->termo;

        if (! $termo->itens()->whereNull('liberado_em')->exists()) {
            $termo->update(['status' => TermoEntrega::ENCERRADO]);
        }
    }

    private function entregar(TermoEntrega $termo, TermoEntregaItem $item): void
    {
        $inicio = $termo->data_entrega->toDateString();

        ResponsabilidadeBem::query()
            ->where('bem_patrimonial_id', $item->bem_patrimonial_id)
            ->where(fn ($consulta) => $consulta->whereNull('data_fim')->orWhere('data_fim', '>=', $inicio))
            ->get()
            ->each(fn (ResponsabilidadeBem $anterior) => $anterior->update([
                'data_fim' => max($anterior->data_inicio->toDateString(), $termo->data_entrega->copy()->subDay()->toDateString()),
            ]));

        $responsabilidade = ResponsabilidadeBem::query()->create([
            'bem_patrimonial_id' => $item->bem_patrimonial_id,
            'empresa_id' => $termo->empresa_id,
            'filial_id' => $item->bem->filial_id,
            'responsavel_id' => $termo->responsavel_id,
            'data_inicio' => $inicio,
            'observacoes' => 'Termo '.$termo->numero,
        ]);

        $item->update(['responsabilidade_bem_id' => $responsabilidade->id]);
        $item->bem->update(['responsavel_id' => $termo->responsavel_id]);
    }

    private function garantirDisponiveis($bens, int $pedidos): void
    {
        if ($bens->count() !== $pedidos) {
            throw ValidationException::withMessages(['itens' => 'Um dos bens escolhidos não existe nesta empresa. Atualize a tela.']);
        }

        foreach ($bens as $bem) {
            if ($bem->itemTermoAtivo !== null) {
                throw ValidationException::withMessages(['itens' => sprintf(
                    'O bem %s já está no termo %s. Transfira ou registre a devolução antes de incluir em outro.',
                    $bem->numero_tombo,
                    $bem->itemTermoAtivo->termo->numero,
                )]);
            }

            if ($bem->status_bem === 'baixado') {
                throw ValidationException::withMessages(['itens' => "O bem {$bem->numero_tombo} foi baixado e não pode ser entregue."]);
            }
        }
    }

    private function proximoNumero(int $empresaId): string
    {
        $prefixo = 'TR-'.now()->format('Y').'-';
        $ultimo = TermoEntrega::query()->where('empresa_id', $empresaId)->where('numero', 'like', $prefixo.'%')->max('numero');

        return $prefixo.str_pad((string) ((int) substr((string) $ultimo, -4) + 1), 4, '0', STR_PAD_LEFT);
    }

    private function travar(TermoEntrega $termo): TermoEntrega
    {
        return TermoEntrega::query()->lockForUpdate()->findOrFail($termo->id);
    }

    /** @param array<string, mixed> $dados */
    private function registrarNaTrilha(string $operacao, TermoEntrega $termo, array $dados = []): void
    {
        $this->log->registrar($operacao, $termo, $termo->empresa_id, [], [
            'numero' => $termo->numero,
            'responsavel' => $termo->dados['responsavel']['nome'],
        ] + $dados);
    }
}
