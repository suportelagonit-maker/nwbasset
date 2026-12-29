<?php

namespace App\Domain\AssetMovements\Services;

use App\Domain\Audit\Services\LogOperacaoPatrimonialService;
use App\Domain\AssetMovements\Models\BaixaBem;
use App\Domain\AssetMovements\Models\HistoricoLocalizacaoBem;
use App\Domain\AssetMovements\Models\ResponsabilidadeBem;
use App\Domain\AssetMovements\Models\TermoEntregaItem;
use App\Domain\AssetMovements\Models\TransferenciaBem;
use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Organization\Models\Local;
use App\Domain\Organization\Models\Responsavel;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BemMovimentacaoService
{
    public function __construct(
        private readonly TermoEntregaService $termos,
        private readonly MudancaDeEmpresaService $mudanca,
    ) {
    }

    public function registrarHistoricoLocalizacao(array $data): HistoricoLocalizacaoBem
    {
        return DB::transaction(function () use ($data): HistoricoLocalizacaoBem {
            $bem = $this->obterBem($data['bem_patrimonial_id']);
            $this->assertBemContexto($bem, $data['empresa_id'], $data['filial_id']);

            $historico = HistoricoLocalizacaoBem::query()->create($data);
            $this->sincronizarLocalizacaoDoBem($bem->fresh());

            return $historico->fresh();
        });
    }

    public function atualizarHistoricoLocalizacao(HistoricoLocalizacaoBem $historico, array $data): HistoricoLocalizacaoBem
    {
        return DB::transaction(function () use ($historico, $data): HistoricoLocalizacaoBem {
            $bem = $this->obterBem($historico->bem_patrimonial_id);

            $historico->update($data);
            $this->sincronizarLocalizacaoDoBem($bem->fresh());

            return $historico->fresh();
        });
    }

    public function removerHistoricoLocalizacao(HistoricoLocalizacaoBem $historico): void
    {
        DB::transaction(function () use ($historico): void {
            $bem = $this->obterBem($historico->bem_patrimonial_id);

            $historico->delete();
            $this->sincronizarLocalizacaoDoBem($bem->fresh());
        });
    }

    /**
     * Leva um ou mais bens para outro local, outra pessoa ou outra empresa.
     * Ou vao todos, ou nao vai nenhum.
     *
     * @param array<string, mixed> $dados
     * @return Collection<int, TransferenciaBem>
     */
    public function mover(int $empresaId, array $dados): Collection
    {
        return DB::transaction(function () use ($empresaId, $dados): Collection {
            $escolhido = ($dados['destino_local_id'] ?? null) ? Local::query()->findOrFail($dados['destino_local_id']) : null;
            $outraEmpresa = $escolhido !== null && (int) $escolhido->empresa_id !== $empresaId;
            $pessoa = $dados['destino_responsavel_id'] ?? null;

            return new Collection(collect($dados['bens'])->sort()->values()->map(function ($bemId) use ($empresaId, $dados, $escolhido, $outraEmpresa, $pessoa): TransferenciaBem {
                $bem = $this->obterBem((int) $bemId);
                $destino = $escolhido ?? $bem->local()->firstOrFail();

                return $this->registrarTransferencia([
                    'bem_patrimonial_id' => $bem->id,
                    'empresa_id' => $empresaId,
                    'filial_id' => $bem->filial_id,
                    'origem_unidade_administrativa_id' => $bem->unidade_administrativa_id,
                    'origem_departamento_id' => $bem->departamento_id,
                    'origem_local_id' => $bem->local_id,
                    'origem_responsavel_id' => $bem->responsavel_id,
                    'destino_empresa_id' => $destino->empresa_id,
                    'destino_filial_id' => $destino->filial_id,
                    'destino_unidade_administrativa_id' => $destino->unidade_administrativa_id,
                    'destino_departamento_id' => $destino->departamento_id,
                    'destino_local_id' => $destino->id,
                    // Sem pessoa nova, na mesma empresa, continua com quem esta.
                    'destino_responsavel_id' => $pessoa ?? ($outraEmpresa ? null : $bem->responsavel_id),
                    'atualizar_responsavel_bem' => $pessoa !== null,
                    'data_transferencia' => $dados['data_transferencia'],
                    'motivo' => $dados['motivo'],
                    'observacoes' => $dados['observacoes'] ?? null,
                ]);
            })->all());
        });
    }

    public function registrarTransferencia(array $data): TransferenciaBem
    {
        return DB::transaction(function () use ($data): TransferenciaBem {
            $bem = $this->obterBem($data['bem_patrimonial_id']);
            $this->assertBemContexto($bem, $data['empresa_id'], $data['filial_id']);
            $this->assertBemNaoBaixado($bem);
            $data += ['destino_empresa_id' => $data['empresa_id'], 'destino_filial_id' => $data['filial_id']];
            $data = $this->resolverResponsaveisDaTransferencia($bem, $data);
            $this->assertOrigemAtual($bem, $data);

            $transferencia = TransferenciaBem::query()->create($data);

            $this->garantirHistoricoDaOrigem($bem, $data['data_transferencia']);
            $this->encerrarHistoricoAtual($bem, $data['data_transferencia']);
            $this->criarHistoricoDestino($transferencia);

            if ($transferencia->mudaDeEmpresa()) {
                $this->mudanca->mudar($bem, $transferencia->destino_empresa_id, [
                    'filial_id' => $transferencia->destino_filial_id,
                    'unidade_administrativa_id' => $transferencia->destino_unidade_administrativa_id,
                    'departamento_id' => $transferencia->destino_departamento_id,
                    'local_id' => $transferencia->destino_local_id,
                ], $transferencia->destino_responsavel_id, $data['data_transferencia']);
            } else {
                $this->aplicarResponsavelDestinoNoBem($bem, $data);
            }

            $this->termos->aoTransferir($bem, $transferencia->id, $data['data_transferencia'], $transferencia->mudaDeEmpresa() || $this->mudaResponsavel($data));
            $this->sincronizarLocalizacaoDoBem($bem->fresh());

            foreach (array_unique([(int) $transferencia->empresa_id, (int) $transferencia->destino_empresa_id]) as $empresaId) {
                app(LogOperacaoPatrimonialService::class)->registrar('TRANSFERENCIA_BEM', $transferencia, $empresaId, [], $transferencia->toArray());
            }

            return $transferencia->fresh();
        });
    }

    public function atualizarTransferencia(TransferenciaBem $transferencia, array $data): TransferenciaBem
    {
        return DB::transaction(function () use ($transferencia, $data): TransferenciaBem {
            $bem = $transferencia->bemPatrimonial()->lockForUpdate()->firstOrFail();
            $historicoRelacionado = $this->encontrarHistoricoDaTransferencia($transferencia);

            // O bem ja esta em outra empresa: refazer o caminho daqui baguncaria o de la.
            if ($transferencia->mudaDeEmpresa() || (int) $bem->empresa_id !== (int) $transferencia->empresa_id) {
                return $this->atualizarSoOTexto($transferencia, $historicoRelacionado, $data);
            }

            $payload = [
                ...$transferencia->only([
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
                ]),
                ...$data,
            ];
            $payload = $this->resolverResponsaveisDaTransferencia($bem, $payload);
            // Depois de transferido o bem ja esta no destino: comparar a origem
            // com o local atual recusava qualquer edicao. Aqui a origem so nao
            // pode mudar em relacao ao que foi registrado.
            $this->assertOrigemRegistrada($transferencia, $payload);
            $this->assertDestinoDiferente($payload);

            $transferencia->update($payload);

            if ($historicoRelacionado) {
                $historicoRelacionado->update([
                    'empresa_id' => $transferencia->destino_empresa_id,
                    'filial_id' => $transferencia->destino_filial_id,
                    'unidade_administrativa_id' => $transferencia->destino_unidade_administrativa_id,
                    'departamento_id' => $transferencia->destino_departamento_id,
                    'local_id' => $transferencia->destino_local_id,
                    'data_inicio' => $transferencia->data_transferencia,
                    'observacoes' => $this->montarObservacaoTransferencia($transferencia),
                ]);
            } else {
                $this->criarHistoricoDestino($transferencia);
            }

            $this->aplicarResponsavelDestinoNoBem($bem, $payload);
            $this->termos->aoTransferir($bem, $transferencia->id, (string) $payload['data_transferencia'], $this->mudaResponsavel($payload));
            $this->sincronizarLocalizacaoDoBem($bem->fresh());

            return $transferencia->fresh();
        });
    }

    /** @param array<string, mixed> $data */
    private function atualizarSoOTexto(TransferenciaBem $transferencia, ?HistoricoLocalizacaoBem $historico, array $data): TransferenciaBem
    {
        foreach (['destino_unidade_administrativa_id', 'destino_departamento_id', 'destino_local_id', 'destino_responsavel_id', 'data_transferencia'] as $campo) {
            $atual = $campo === 'data_transferencia' ? $transferencia->data_transferencia->toDateString() : (string) $transferencia->{$campo};
            $novo = $campo === 'data_transferencia' ? Carbon::parse($data[$campo] ?? $atual)->toDateString() : (string) ($data[$campo] ?? $atual);

            if ($novo !== $atual) {
                throw ValidationException::withMessages([
                    $campo => 'O bem mudou de empresa. Aqui só dá para corrigir o motivo e as observações; para mudar o destino, exclua a transferência e faça outra.',
                ]);
            }
        }

        $transferencia->update(collect($data)->only(['motivo', 'observacoes'])->all());
        $historico?->update(['observacoes' => $this->montarObservacaoTransferencia($transferencia)]);

        return $transferencia->fresh();
    }

    public function removerTransferencia(TransferenciaBem $transferencia): void
    {
        DB::transaction(function () use ($transferencia): void {
            $bem = $transferencia->bemPatrimonial()->lockForUpdate()->firstOrFail();
            $historicoRelacionado = $this->encontrarHistoricoDaTransferencia($transferencia);
            $ultimaId = TransferenciaBem::query()
                ->where('bem_patrimonial_id', $bem->id)
                ->orderByDesc('data_transferencia')
                ->orderByDesc('id')
                ->value('id');
            $ultima = (int) $ultimaId === (int) $transferencia->id;
            $desfazer = $ultima && ($transferencia->mudaDeEmpresa() || (int) $bem->local_id === (int) $transferencia->destino_local_id);

            if ($transferencia->mudaDeEmpresa()) {
                $this->desfazerMudancaDeEmpresa($bem, $transferencia, $ultima);
            }

            if ($historicoRelacionado) {
                $historicoRelacionado->delete();
            }

            if ($desfazer) {
                $this->termos->aoDesfazer($bem, TermoEntregaItem::TRANSFERENCIA, $transferencia->id);
                $this->devolverBemParaOrigem($bem, $transferencia);

                if ($transferencia->mudaDeEmpresa()) {
                    $this->mudanca->reabrirResponsabilidade($bem, $transferencia->data_transferencia->toDateString());
                }
            }

            $transferencia->delete();
            $this->sincronizarLocalizacaoDoBem($bem->fresh());
        });
    }

    /** Volta o bem para a empresa de onde saiu, se nada aconteceu com ele depois. */
    private function desfazerMudancaDeEmpresa(BemPatrimonial $bem, TransferenciaBem $transferencia, bool $ultima): void
    {
        if (! $ultima || (int) $bem->empresa_id !== (int) $transferencia->destino_empresa_id) {
            throw ValidationException::withMessages(['bem_patrimonial_id' => 'O bem já foi transferido de novo. Desfaça primeiro a transferência mais recente.']);
        }

        $this->assertBemNaoBaixado($bem);
        $this->termos->garantirForaDeTermo($bem->id, 'bem_patrimonial_id', 'Cancele o termo ou registre a devolução antes de desfazer.');
        $this->mudanca->mudar($bem, $transferencia->empresa_id, [
            'filial_id' => $transferencia->filial_id,
            'unidade_administrativa_id' => $transferencia->origem_unidade_administrativa_id,
            'departamento_id' => $transferencia->origem_departamento_id,
            'local_id' => $transferencia->origem_local_id,
        ], $transferencia->origem_responsavel_id, $transferencia->data_transferencia->toDateString());
    }

    public function registrarBaixa(array $data): BaixaBem
    {
        return DB::transaction(function () use ($data): BaixaBem {
            $bem = $this->obterBem($data['bem_patrimonial_id']);
            $this->assertBemContexto($bem, $data['empresa_id'], $data['filial_id']);

            $jaExisteBaixa = BaixaBem::query()
                ->where('bem_patrimonial_id', $bem->id)
                ->exists();

            if ($jaExisteBaixa) {
                throw ValidationException::withMessages([
                    'bem_patrimonial_id' => 'O bem informado ja possui baixa registrada.',
                ]);
            }

            $baixa = BaixaBem::query()->create($data);
            $bem->update(['status_bem' => 'baixado']);
            $this->termos->aoBaixar($bem, (string) $baixa->data_baixa);
            app(LogOperacaoPatrimonialService::class)->registrar(
                'BAIXA_BEM',
                $baixa,
                $baixa->empresa_id,
                ['status_bem' => 'ativo'],
                ['status_bem' => 'baixado'] + $baixa->toArray(),
            );

            return $baixa->fresh();
        });
    }

    public function atualizarBaixa(BaixaBem $baixa, array $data): BaixaBem
    {
        return DB::transaction(function () use ($baixa, $data): BaixaBem {
            $baixa->update($data);
            $baixa->bemPatrimonial()->firstOrFail()->update(['status_bem' => 'baixado']);

            return $baixa->fresh();
        });
    }

    public function removerBaixa(BaixaBem $baixa): void
    {
        DB::transaction(function () use ($baixa): void {
            $bem = $baixa->bemPatrimonial()->firstOrFail();

            $baixa->delete();

            $possuiOutraBaixa = BaixaBem::query()
                ->where('bem_patrimonial_id', $bem->id)
                ->exists();

            if (! $possuiOutraBaixa) {
                $bem->update(['status_bem' => 'ativo']);
                $this->termos->aoDesfazer($bem, TermoEntregaItem::BAIXA);
            }
        });
    }

    public function registrarResponsabilidade(array $data): ResponsabilidadeBem
    {
        return DB::transaction(function () use ($data): ResponsabilidadeBem {
            $bem = $this->obterBem($data['bem_patrimonial_id']);
            $this->assertBemContexto($bem, $data['empresa_id'], $data['filial_id']);
            $this->termos->garantirForaDeTermo($bem->id, 'bem_patrimonial_id');
            $this->validarSobreposicaoResponsabilidade($data);

            $responsabilidade = ResponsabilidadeBem::query()->create($data);
            $this->sincronizarResponsavelDoBem($bem->fresh());

            return $responsabilidade->fresh();
        });
    }

    public function atualizarResponsabilidade(ResponsabilidadeBem $responsabilidade, array $data): ResponsabilidadeBem
    {
        return DB::transaction(function () use ($responsabilidade, $data): ResponsabilidadeBem {
            $this->garantirResponsabilidadeLivre($responsabilidade);
            $payload = [
                ...$responsabilidade->only([
                    'bem_patrimonial_id',
                    'empresa_id',
                    'filial_id',
                    'responsavel_id',
                    'data_inicio',
                    'data_fim',
                ]),
                ...$data,
            ];

            $this->validarSobreposicaoResponsabilidade($payload, $responsabilidade->id);
            $responsabilidade->update($data);
            $this->sincronizarResponsavelDoBem($responsabilidade->bemPatrimonial()->firstOrFail());

            return $responsabilidade->fresh();
        });
    }

    public function removerResponsabilidade(ResponsabilidadeBem $responsabilidade): void
    {
        DB::transaction(function () use ($responsabilidade): void {
            $this->garantirResponsabilidadeLivre($responsabilidade);
            $bem = $responsabilidade->bemPatrimonial()->firstOrFail();

            $responsabilidade->delete();
            $this->sincronizarResponsavelDoBem($bem->fresh());
        });
    }

    public function sincronizarLocalizacaoDoBem(BemPatrimonial $bem): void
    {
        $historicoAtual = HistoricoLocalizacaoBem::query()
            ->where('bem_patrimonial_id', $bem->id)
            // O que veio de outra empresa traz o historico de la.
            ->where('empresa_id', $bem->empresa_id)
            ->orderByRaw('CASE WHEN data_fim IS NULL THEN 0 ELSE 1 END')
            ->orderByDesc('data_inicio')
            ->orderByDesc('id')
            ->first();

        if (! $historicoAtual) {
            return;
        }

        if ((int) $bem->filial_id !== (int) $historicoAtual->filial_id) {
            $this->mudanca->levarAnexos($bem, $bem->empresa_id, $historicoAtual->filial_id);
        }

        $bem->update([
            'filial_id' => $historicoAtual->filial_id,
            'unidade_administrativa_id' => $historicoAtual->unidade_administrativa_id,
            'departamento_id' => $historicoAtual->departamento_id,
            'local_id' => $historicoAtual->local_id,
        ]);
    }

    public function sincronizarResponsavelDoBem(BemPatrimonial $bem): void
    {
        $hoje = Carbon::today()->toDateString();

        $responsabilidadeAtual = ResponsabilidadeBem::query()
            ->where('bem_patrimonial_id', $bem->id)
            ->where('empresa_id', $bem->empresa_id)
            ->where('data_inicio', '<=', $hoje)
            ->where(function ($query) use ($hoje): void {
                $query->whereNull('data_fim')
                    ->orWhere('data_fim', '>=', $hoje);
            })
            ->orderByDesc('data_inicio')
            ->orderByDesc('id')
            ->first();

        $bem->update([
            'responsavel_id' => $responsabilidadeAtual?->responsavel_id,
        ]);
    }

    protected function obterBem(int $bemPatrimonialId): BemPatrimonial
    {
        return BemPatrimonial::query()
            ->lockForUpdate()
            ->findOrFail($bemPatrimonialId);
    }

    protected function assertBemContexto(BemPatrimonial $bem, int $empresaId, int $filialId): void
    {
        if ($bem->empresa_id !== $empresaId || $bem->filial_id !== $filialId) {
            throw ValidationException::withMessages([
                'bem_patrimonial_id' => 'O bem informado nao pertence ao contexto de empresa e filial enviado.',
            ]);
        }
    }

    protected function assertBemNaoBaixado(BemPatrimonial $bem): void
    {
        if ($bem->status_bem === 'baixado') {
            throw ValidationException::withMessages([
                'bem_patrimonial_id' => 'Nao e permitido transferir um bem com status baixado.',
            ]);
        }
    }

    protected function assertOrigemAtual(BemPatrimonial $bem, array $data): void
    {
        $origemInalterada = $bem->unidade_administrativa_id === $data['origem_unidade_administrativa_id']
            && $bem->departamento_id === $data['origem_departamento_id']
            && $bem->local_id === $data['origem_local_id'];

        if (! $origemInalterada) {
            throw ValidationException::withMessages([
                'origem_local_id' => 'A origem informada nao corresponde a localizacao atual do bem.',
            ]);
        }

        $this->assertDestinoDiferente($data);

        if (isset($data['origem_responsavel_id']) && $data['origem_responsavel_id'] !== null) {
            if ((int) $data['origem_responsavel_id'] !== (int) ($bem->responsavel_id ?? 0)) {
                throw ValidationException::withMessages([
                    'origem_responsavel_id' => 'O responsavel de origem deve corresponder ao responsavel atual do bem.',
                ]);
            }
        }
    }

    protected function assertOrigemRegistrada(TransferenciaBem $transferencia, array $data): void
    {
        foreach (['origem_unidade_administrativa_id', 'origem_departamento_id', 'origem_local_id'] as $campo) {
            if ((int) $data[$campo] !== (int) $transferencia->{$campo}) {
                throw ValidationException::withMessages([
                    $campo => 'A origem de uma transferência já registrada não pode ser alterada.',
                ]);
            }
        }
    }

    /**
     * Bem cadastrado direto no local nao tem historico. Sem registrar a origem
     * na primeira transferencia, o periodo anterior sumia da rastreabilidade.
     */
    protected function garantirHistoricoDaOrigem(BemPatrimonial $bem, string $dataTransferencia): void
    {
        if ($bem->local_id === null || HistoricoLocalizacaoBem::query()->where('bem_patrimonial_id', $bem->id)->exists()) {
            return;
        }

        $limite = Carbon::parse($dataTransferencia)->toDateString();
        $inicio = Carbon::parse($bem->data_inicio_uso ?? $bem->data_aquisicao ?? $bem->created_at)->toDateString();

        HistoricoLocalizacaoBem::query()->create([
            'bem_patrimonial_id' => $bem->id,
            'empresa_id' => $bem->empresa_id,
            'filial_id' => $bem->filial_id,
            'unidade_administrativa_id' => $bem->unidade_administrativa_id,
            'departamento_id' => $bem->departamento_id,
            'local_id' => $bem->local_id,
            'data_inicio' => min($inicio, $limite),
            'observacoes' => 'Localização do cadastro do bem.',
        ]);
    }

    /** Excluir a ultima transferencia desfaz o movimento: local, responsavel e historico. */
    protected function devolverBemParaOrigem(BemPatrimonial $bem, TransferenciaBem $transferencia): void
    {
        HistoricoLocalizacaoBem::query()
            ->where('bem_patrimonial_id', $bem->id)
            ->where('local_id', $transferencia->origem_local_id)
            ->whereDate('data_fim', $transferencia->data_transferencia)
            ->orderByDesc('id')
            ->first()
            ?->update(['data_fim' => null]);

        if ((int) $bem->filial_id !== (int) $transferencia->filial_id) {
            $this->mudanca->levarAnexos($bem, $bem->empresa_id, $transferencia->filial_id);
        }

        $dados = [
            'filial_id' => $transferencia->filial_id,
            'unidade_administrativa_id' => $transferencia->origem_unidade_administrativa_id,
            'departamento_id' => $transferencia->origem_departamento_id,
            'local_id' => $transferencia->origem_local_id,
        ];

        if ($transferencia->destino_responsavel_id !== null
            && (int) $bem->responsavel_id === (int) $transferencia->destino_responsavel_id) {
            $dados['responsavel_id'] = $transferencia->origem_responsavel_id;
        }

        $bem->update($dados);
    }

    protected function assertDestinoDiferente(array $data): void
    {
        $destinoDiferente = $data['origem_unidade_administrativa_id'] !== $data['destino_unidade_administrativa_id']
            || $data['origem_departamento_id'] !== $data['destino_departamento_id']
            || $data['origem_local_id'] !== $data['destino_local_id']
            || $data['empresa_id'] !== $data['destino_empresa_id']
            // Passar o bem de uma pessoa para outra, na mesma sala, tambem e transferencia.
            || ($this->mudaResponsavel($data) && ($data['origem_responsavel_id'] ?? null) !== ($data['destino_responsavel_id'] ?? null));

        if (! $destinoDiferente) {
            throw ValidationException::withMessages([
                'destino_local_id' => 'Origem e destino da transferencia nao podem ser iguais.',
            ]);
        }
    }

    protected function encerrarHistoricoAtual(BemPatrimonial $bem, string $dataReferencia): void
    {
        $historicoAtual = HistoricoLocalizacaoBem::query()
            ->where('bem_patrimonial_id', $bem->id)
            ->whereNull('data_fim')
            ->orderByDesc('data_inicio')
            ->orderByDesc('id')
            ->first();

        if (! $historicoAtual) {
            return;
        }

        if ($historicoAtual->data_inicio?->toDateString() > $dataReferencia) {
            throw ValidationException::withMessages([
                'data_transferencia' => 'A data da transferencia nao pode ser anterior ao inicio da localizacao atual.',
            ]);
        }

        $historicoAtual->update([
            'data_fim' => $dataReferencia,
        ]);
    }

    protected function criarHistoricoDestino(TransferenciaBem $transferencia): HistoricoLocalizacaoBem
    {
        return HistoricoLocalizacaoBem::query()->create([
            'bem_patrimonial_id' => $transferencia->bem_patrimonial_id,
            'empresa_id' => $transferencia->destino_empresa_id,
            'filial_id' => $transferencia->destino_filial_id,
            'unidade_administrativa_id' => $transferencia->destino_unidade_administrativa_id,
            'departamento_id' => $transferencia->destino_departamento_id,
            'local_id' => $transferencia->destino_local_id,
            'data_inicio' => $transferencia->data_transferencia,
            'observacoes' => $this->montarObservacaoTransferencia($transferencia),
        ]);
    }

    protected function encontrarHistoricoDaTransferencia(TransferenciaBem $transferencia): ?HistoricoLocalizacaoBem
    {
        return HistoricoLocalizacaoBem::query()
            ->where('bem_patrimonial_id', $transferencia->bem_patrimonial_id)
            ->where('empresa_id', $transferencia->destino_empresa_id)
            ->where('filial_id', $transferencia->destino_filial_id)
            ->where('unidade_administrativa_id', $transferencia->destino_unidade_administrativa_id)
            ->where('departamento_id', $transferencia->destino_departamento_id)
            ->where('local_id', $transferencia->destino_local_id)
            ->whereDate('data_inicio', $transferencia->data_transferencia)
            ->orderByDesc('id')
            ->first();
    }

    protected function montarObservacaoTransferencia(TransferenciaBem $transferencia): string
    {
        $observacoes = trim((string) $transferencia->observacoes);
        $base = 'Transferencia patrimonial: '.$transferencia->motivo;

        return $observacoes !== ''
            ? $base.' - '.$observacoes
            : $base;
    }

    protected function validarSobreposicaoResponsabilidade(array $data, ?int $ignorarId = null): void
    {
        $dataInicio = Carbon::parse($data['data_inicio'])->toDateString();
        $dataFim = isset($data['data_fim']) && $data['data_fim'] !== null
            ? Carbon::parse($data['data_fim'])->toDateString()
            : null;

        $query = ResponsabilidadeBem::query()
            ->where('bem_patrimonial_id', $data['bem_patrimonial_id']);

        if ($ignorarId !== null) {
            $query->where('id', '!=', $ignorarId);
        }

        $query->where(function ($query) use ($dataInicio, $dataFim): void {
            if ($dataFim !== null) {
                $query->where('data_inicio', '<=', $dataFim);
            }

            if ($dataFim === null) {
                $query->where(function ($query) use ($dataInicio): void {
                    $query->whereNull('data_fim')
                        ->orWhere('data_fim', '>=', $dataInicio);
                });

                return;
            }

            $query->where(function ($query) use ($dataInicio): void {
                $query->whereNull('data_fim')
                    ->orWhere('data_fim', '>=', $dataInicio);
            });
        });

        if ($query->exists()) {
            throw ValidationException::withMessages([
                'data_inicio' => 'Ja existe responsabilidade em periodo conflitante para este bem.',
            ]);
        }
    }

    protected function resolverResponsaveisDaTransferencia(BemPatrimonial $bem, array $data): array
    {
        $origemResponsavelId = array_key_exists('origem_responsavel_id', $data)
            ? $data['origem_responsavel_id']
            : $bem->responsavel_id;

        $data['origem_responsavel_id'] = $origemResponsavelId !== null
            ? (int) $origemResponsavelId
            : null;

        // Quem recebeu o bem por termo pode ser de outro departamento.
        if ($data['origem_responsavel_id'] !== null && $data['origem_responsavel_id'] !== (int) $bem->responsavel_id) {
            $this->assertResponsavelContexto(
                $data['origem_responsavel_id'],
                (int) $data['empresa_id'],
                'origem_responsavel_id',
            );
        }

        $destinoResponsavelId = $data['destino_responsavel_id'] ?? null;
        $data['destino_responsavel_id'] = $destinoResponsavelId !== null && $destinoResponsavelId !== ''
            ? (int) $destinoResponsavelId
            : null;

        if ($data['destino_responsavel_id'] !== null) {
            $this->assertResponsavelContexto(
                $data['destino_responsavel_id'],
                (int) $data['destino_empresa_id'],
                'destino_responsavel_id',
            );
        }

        return $data;
    }

    protected function assertResponsavelContexto(
        int $responsavelId,
        int $empresaId,
        string $field,
    ): void {
        $existeNoContexto = Responsavel::query()
            ->where('id', $responsavelId)
            ->where('empresa_id', $empresaId)
            ->exists();

        if (! $existeNoContexto) {
            throw ValidationException::withMessages([
                $field => 'O responsavel informado nao pertence ao contexto da transferencia.',
            ]);
        }
    }

    private function mudaResponsavel(array $data): bool
    {
        return filter_var($data['atualizar_responsavel_bem'] ?? false, FILTER_VALIDATE_BOOL)
            && ($data['destino_responsavel_id'] ?? null) !== null;
    }

    private function garantirResponsabilidadeLivre(ResponsabilidadeBem $responsabilidade): void
    {
        $item = $this->termos->itemAtivo((int) $responsabilidade->bem_patrimonial_id);

        if ($item !== null && (int) $item->responsabilidade_bem_id === (int) $responsabilidade->id) {
            $this->termos->garantirForaDeTermo((int) $responsabilidade->bem_patrimonial_id, 'bem_patrimonial_id');
        }
    }

    protected function aplicarResponsavelDestinoNoBem(BemPatrimonial $bem, array $data): void
    {
        if (! $this->mudaResponsavel($data)) {
            return;
        }

        $bem->update([
            'responsavel_id' => $data['destino_responsavel_id'],
        ]);
    }
}
