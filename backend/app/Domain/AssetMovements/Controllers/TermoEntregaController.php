<?php

namespace App\Domain\AssetMovements\Controllers;

use App\Domain\AssetMovements\Models\TermoEntrega;
use App\Domain\AssetMovements\Models\TermoEntregaArquivo;
use App\Domain\AssetMovements\Services\AssinaturaTermoService;
use App\Domain\AssetMovements\Services\TermoEntregaService;
use App\Domain\AssetRegistry\Models\BemPatrimonial;
use App\Domain\Organization\Models\Responsavel;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class TermoEntregaController extends Controller
{
    public function __construct(private readonly TermoEntregaService $termos)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $pagina = TermoEntrega::query()
            ->with(['itens', 'arquivos'])
            ->where('empresa_id', $this->empresaId($request))
            ->orderByDesc('id')
            ->paginate(min(200, max(1, $request->integer('per_page', 15))));

        return response()->json([
            'data' => $pagina->getCollection()->map(fn (TermoEntrega $termo) => $this->resumo($termo))->all(),
            'meta' => ['current_page' => $pagina->currentPage(), 'last_page' => $pagina->lastPage(), 'total' => $pagina->total()],
        ]);
    }

    /** O que a tela de emissao precisa: pessoas e bens, dizendo quais ja estao em termo. */
    public function opcoes(Request $request): JsonResponse
    {
        $empresaId = $this->empresaId($request);

        $bens = BemPatrimonial::query()
            ->with(['tipoProduto:id,nome', 'local:id,nome', 'responsavel:id,nome', 'imagens', 'itemTermoAtivo.termo'])
            ->where('empresa_id', $empresaId)
            ->whereRaw("COALESCE(status_bem, '') <> 'baixado'")
            ->orderBy('numero_tombo')
            ->get()
            ->map(fn (BemPatrimonial $bem) => [
                'id' => $bem->id,
                'tombo' => $bem->numero_tombo,
                'nome' => $bem->nome,
                'detalhe' => implode(' ', array_filter([$bem->marca, $bem->modelo])),
                'serie' => $bem->numero_serie,
                'local' => $bem->local?->nome,
                'responsavel' => $bem->responsavel?->nome,
                'foto' => $bem->imagens->first()?->url,
                'termo' => $bem->termoAtivo(),
            ]);

        $responsaveis = Responsavel::query()
            ->with('departamento:id,nome')
            ->where('empresa_id', $empresaId)
            ->where('status', 'ativo')
            ->orderBy('nome')
            ->get()
            ->map(fn (Responsavel $pessoa) => [
                'id' => $pessoa->id,
                'nome' => $pessoa->nome,
                'cargo' => $pessoa->cargo,
                'departamento' => $pessoa->departamento?->nome,
                'tem_cpf' => trim((string) $pessoa->cpf) !== '',
            ]);

        return response()->json(['data' => ['bens' => $bens, 'responsaveis' => $responsaveis]]);
    }

    public function store(Request $request): JsonResponse
    {
        $empresaId = $this->empresaId($request);
        $dados = $request->validate([
            'responsavel_id' => ['required', 'integer', Rule::exists('responsaveis', 'id')->where('empresa_id', $empresaId)],
            'data_entrega' => ['required', 'date'],
            'uso_exclusivo' => ['required', 'boolean'],
            'uso_descricao' => ['nullable', 'string', 'max:500', Rule::requiredIf(! $request->boolean('uso_exclusivo'))],
            'observacoes' => ['nullable', 'string', 'max:1000'],
            'itens' => ['required', 'array', 'min:1', 'max:100'],
            'itens.*.bem_patrimonial_id' => ['required', 'integer', 'distinct'],
            'itens.*.acessorios' => ['nullable', 'string', 'max:300'],
        ], [
            'responsavel_id.required' => 'Escolha quem vai receber os bens.',
            'uso_descricao.required' => 'Diga quem mais vai usar os bens e para quê.',
            'itens.required' => 'Escolha pelo menos um bem.',
        ]);

        $termo = $this->termos->emitir($empresaId, $dados + ['uso_descricao' => null], $request->user()?->id);

        return response()->json(['data' => $this->detalhe($termo->fresh())], 201);
    }

    public function show(TermoEntrega $termo): JsonResponse
    {
        $this->empresaContext()->garantirModelDaEmpresa($termo);

        return response()->json(['data' => $this->detalhe($termo)]);
    }

    public function anexar(Request $request, TermoEntrega $termo): JsonResponse
    {
        $this->empresaContext()->garantirModelDaEmpresa($termo);
        $request->validate(
            ['arquivo' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png,webp', 'max:10240']],
            ['arquivo.required' => 'Escolha a foto ou o PDF da via assinada.', 'arquivo.mimes' => 'Envie PDF, JPG ou PNG.', 'arquivo.max' => 'O arquivo passa de 10 MB.'],
        );
        $this->termos->anexarAssinado($termo, $request->file('arquivo'), $request->user()?->id);

        return response()->json(['data' => $this->detalhe($termo->fresh())]);
    }

    /** Link para a pessoa assinar no proprio celular (vira QR Code na tela). */
    public function link(TermoEntrega $termo, AssinaturaTermoService $assinaturas): JsonResponse
    {
        $this->empresaContext()->garantirModelDaEmpresa($termo);

        return response()->json(['data' => ['codigo' => $assinaturas->gerarLink($termo), 'expira_em' => $termo->link_expira_em->toIso8601String()]]);
    }

    public function devolver(Request $request, TermoEntrega $termo): JsonResponse
    {
        $this->empresaContext()->garantirModelDaEmpresa($termo);
        $dados = $request->validate([
            'data_devolucao' => ['required', 'date_format:Y-m-d'],
            'recebido_por' => ['required', 'string', 'max:150'],
            'itens' => ['required', 'array', 'min:1'],
            'itens.*.id' => ['required', 'integer', 'distinct'],
            'itens.*.estado' => ['required', 'string', 'max:300'],
        ], [
            'recebido_por.required' => 'Informe quem recebeu os bens de volta.',
            'itens.required' => 'Escolha pelo menos um bem devolvido.',
            'itens.*.estado.required' => 'Informe o estado de cada bem devolvido.',
        ]);
        $this->termos->devolver($termo, $dados);

        return response()->json(['data' => $this->detalhe($termo->fresh())]);
    }

    public function cancelar(Request $request, TermoEntrega $termo): JsonResponse
    {
        $this->empresaContext()->garantirModelDaEmpresa($termo);
        $dados = $request->validate(['motivo' => ['required', 'string', 'min:3', 'max:500']], ['motivo.*' => 'Escreva o motivo do cancelamento.']);
        $this->termos->cancelar($termo, $dados['motivo']);

        return response()->json(['data' => $this->detalhe($termo->fresh())]);
    }

    public function arquivo(TermoEntrega $termo, int $arquivo): Response
    {
        $this->empresaContext()->garantirModelDaEmpresa($termo);
        $guardado = TermoEntregaArquivo::query()->where('termo_id', $termo->id)->findOrFail($arquivo);

        return response(base64_decode($guardado->conteudo_base64), 200, [
            'Content-Type' => $guardado->mime_type,
            'Content-Disposition' => 'inline; filename="'.$termo->numero.'-assinado.'.(['application/pdf' => 'pdf', 'image/png' => 'png', 'image/webp' => 'webp'][$guardado->mime_type] ?? 'jpg').'"',
            'X-Content-Type-Options' => 'nosniff',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function modelo(Request $request): JsonResponse
    {
        return response()->json(['data' => [
            'texto' => $this->termos->textoDaEmpresa($this->empresaId($request)),
            'padrao' => config('termo_entrega.texto'),
        ]]);
    }

    public function salvarModelo(Request $request): JsonResponse
    {
        $dados = $request->validate(['texto' => ['required', 'string', 'min:50', 'max:8000']], ['texto.*' => 'Escreva o texto do termo (de 50 a 8.000 letras).']);
        DB::table('termos_entrega_modelos')->updateOrInsert(
            ['empresa_id' => $this->empresaId($request)],
            ['texto' => $dados['texto'], 'created_at' => now(), 'updated_at' => now()],
        );

        return $this->modelo($request);
    }

    private function empresaId(Request $request): int
    {
        return (int) $request->attributes->get('empresa_id');
    }

    /** @return array<string, mixed> */
    private function resumo(TermoEntrega $termo): array
    {
        return [
            'id' => $termo->id,
            'numero' => $termo->numero,
            'status' => $termo->status,
            'data_entrega' => $termo->data_entrega->toDateString(),
            'responsavel' => $termo->dados['responsavel']['nome'],
            'assinado_em' => $termo->assinado_em?->toIso8601String(),
            'pelo_celular' => $termo->assinatura !== null,
            'motivo_cancelamento' => $termo->motivo_cancelamento,
            'itens' => $termo->itens->map(fn ($item) => [
                'id' => $item->id,
                'bem_patrimonial_id' => $item->bem_patrimonial_id,
                'acessorios' => $item->acessorios,
                'liberado_em' => $item->liberado_em?->toDateString(),
                'liberado_motivo' => $item->liberado_motivo,
                'estado_devolucao' => $item->estado_devolucao,
                'recebido_por' => $item->recebido_por,
            ] + $item->dados)->all(),
            'arquivos' => $termo->arquivos->map(fn ($arquivo) => [
                'id' => $arquivo->id,
                'nome' => $arquivo->nome_original,
                'enviado_em' => $arquivo->created_at?->toDateString(),
            ])->all(),
        ];
    }

    /** @return array<string, mixed> */
    public function detalhe(TermoEntrega $termo): array
    {
        return $this->resumo($termo->load(['itens', 'arquivos'])) + [
            'empresa' => $termo->dados['empresa'],
            'pessoa' => ['cpf' => $termo->cpfDoResponsavel()] + $termo->dados['responsavel'],
            'uso_exclusivo' => $termo->uso_exclusivo,
            'uso_descricao' => $termo->uso_descricao,
            'observacoes' => $termo->observacoes,
            'texto' => $termo->texto,
            'emitido_por' => $termo->criador?->nome,
            'assinatura' => $termo->assinatura ? [
                'em' => $termo->assinatura['em'],
                'ip' => $termo->assinatura['ip'],
                'codigo' => $termo->assinatura['codigo'],
                'declaracao' => $termo->assinatura['declaracao'],
                'imagem' => $termo->assinatura_imagem,
                'integro' => app(AssinaturaTermoService::class)->integro($termo),
            ] : null,
        ];
    }
}
