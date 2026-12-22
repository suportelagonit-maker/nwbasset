import type { ModuleConfig } from '@/components/GenericModuleManagement';
import { formatarValor, MOEDAS, moedaEstrangeira, simboloDaMoeda } from '@/lib/moeda';
import TratarDivergencia from '@/components/TratarDivergencia';

/** Rótulo legível dos códigos de tipo de divergência gravados no banco. */
const TIPO_DIVERGENCIA_LABEL: Record<string, string> = {
  NAO_ENCONTRADO: 'Não encontrado',
  SEM_TOMBO: 'Sem tombo',
  LOCAL_DIFERENTE: 'Local diferente',
  RESPONSAVEL_DIFERENTE: 'Responsável diferente',
};

const STATUS_INVENTARIO_LABEL: Record<string, string> = {
  ABERTO: 'Aberto',
  EM_ANDAMENTO: 'Em andamento',
  FINALIZADO: 'Finalizado',
};

const filialLookup = {
  key: 'filiais',
  path: 'filiais',
  label: (item: Record<string, unknown>) => `${item.nome ?? `Filial #${item.id ?? ''}`}${item.matriz && !/matriz/i.test(String(item.nome ?? '')) ? ' - Matriz' : ''}`,
} as const;

const unidadeLookup = {
  key: 'unidades',
  path: 'unidades-administrativas',
  label: (item: Record<string, unknown>) => String(item.nome ?? `Unidade #${item.id ?? ''}`),
} as const;

const departamentoLookup = {
  key: 'departamentos',
  path: 'departamentos',
  label: (item: Record<string, unknown>) => String(item.nome ?? `Departamento #${item.id ?? ''}`),
} as const;

const localLookup = {
  key: 'locais',
  path: 'locais',
  label: (item: Record<string, unknown>) => String(item.nome ?? `Local #${item.id ?? ''}`),
} as const;

const responsavelLookup = {
  key: 'responsaveis',
  path: 'responsaveis',
  label: (item: Record<string, unknown>) => String(item.nome ?? `Responsável #${item.id ?? ''}`),
} as const;

const bemLookup = {
  key: 'bens',
  path: 'bens',
  label: (item: Record<string, unknown>) =>
    `${item.numero_tombo ?? `Bem #${item.id ?? ''}`}${item.nome ? ` - ${item.nome}` : ''}`,
} as const;

const inventarioLookup = {
  key: 'inventarios',
  path: 'inventarios',
  label: (item: Record<string, unknown>) => `${item.nome ?? `Inventário #${item.id ?? ''}`}${item.status ? ` - ${STATUS_INVENTARIO_LABEL[String(item.status)] ?? item.status}` : ''}`,
} as const;

const metodoLookup = {
  key: 'metodos',
  path: 'metodos-depreciacao',
  label: (item: Record<string, unknown>) => `${item.nome ?? `Método #${item.id ?? ''}`}${item.codigo ? ` - ${item.codigo}` : ''}`,
} as const;

const tipoBemLookup = {
  key: 'tipos_bens',
  path: 'tipos-bens-patrimoniais',
  label: (item: Record<string, unknown>) => String(item.nome ?? `Tipo #${item.id ?? ''}`),
} as const;

const regraDepreciacaoLookup = {
  key: 'regras_depreciacao',
  path: 'regras-depreciacao?per_page=500&ativo=1&base_regra=fiscal',
  label: (item: Record<string, unknown>) =>
    String(item.nome_regra ?? item.tipo_bem ?? ((item.tipo_bem_objeto as Record<string, unknown> | undefined)?.nome) ?? `Regra #${item.id ?? ''}`),
} as const;

const plaquetaDisponivelLookup = {
  key: 'plaquetas_disponiveis',
  path: 'plaquetas?disponivel_para_vinculo=1&per_page=500',
  label: (item: Record<string, unknown>) => String(item.numero_plaqueta ?? item.codigo_plaqueta ?? item.id ?? ''),
} as const;

const tiposProdutoLookup = {
  key: 'tipos_produtos',
  path: 'tipos-produtos?per_page=500&ativo=1',
  label: (item: Record<string, unknown>) => String(item.nome ?? `Produto #${item.id ?? ''}`),
} as const;

/**
 * Data da API ("2026-12-14" ou "2026-12-14T03:00:00.000000Z") para dd/mm/aaaa.
 * Usa só a parte da data, sem passar por Date: converter o fuso fazia a data
 * voltar um dia. Vazio devolve null, para o "?? 'Sem data'" continuar valendo.
 */
function formatDate(value: unknown): string | null {
  const texto = String(value ?? '').trim();
  const partes = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (partes) {
    return `${partes[3]}/${partes[2]}/${partes[1]}`;
  }
  return texto === '' ? null : texto;
}

/** O número interno (ID) só ajuda no computador; no celular ele é ruído. */
function primaryCell(title: unknown, subtitle: unknown) {
  const texto = String(subtitle ?? 'Sem detalhes');
  const resto = texto.replace(/(?:^| \| )ID \d+(?: \| )?/, '');
  const temId = resto !== texto;

  return (
    <div>
      <p className="font-semibold">{String(title ?? 'Sem identificação')}</p>
      <p className={`mt-1 text-xs text-[var(--muted)] ${resto === '' || resto === 'Sem descrição' ? 'max-md:hidden' : ''}`}>
        {temId && resto !== '' ? (
          <>
            <span className="max-md:hidden">{texto}</span>
            <span className="md:hidden">{resto}</span>
          </>
        ) : (
          texto
        )}
      </p>
    </div>
  );
}

function formatCurrency(value: unknown) {
  const numericValue = Number(value ?? 0);

  if (!Number.isFinite(numericValue)) {
    return 'R$ 0,00';
  }

  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(numericValue);
}

const baixaMotivoOptions = [
  { value: 'OBSOLESCENCIA', label: 'Obsolescência' },
  { value: 'DANO_IRRECUPERAVEL', label: 'Dano irrecuperável' },
  { value: 'ROUBO_FURTO', label: 'Roubo / furto' },
  { value: 'EXTRAVIO', label: 'Extravio' },
  { value: 'SINISTRO', label: 'Sinistro' },
  { value: 'DOACAO', label: 'Doação' },
  { value: 'VENDA', label: 'Venda' },
  { value: 'SUCATEAMENTO', label: 'Sucateamento' },
  { value: 'AJUSTE_INVENTARIO', label: 'Ajuste de inventário' },
  { value: 'OUTRO', label: 'Outro' },
] as const;

function getBaixaMotivoLabel(value: unknown) {
  return baixaMotivoOptions.find((option) => option.value === String(value ?? ''))?.label ?? String(value ?? 'Sem motivo');
}

function getLookupId(item: Record<string, unknown>, foreignKey: string): string {
  const directValue = item[foreignKey];
  if (directValue !== null && directValue !== undefined && directValue !== '') {
    return String(directValue);
  }

  if (!foreignKey.endsWith('_id')) {
    return '';
  }

  const relationKey = foreignKey.slice(0, -3);
  const relation = item[relationKey];

  if (relation && typeof relation === 'object') {
    const relationId = (relation as Record<string, unknown>).id;
    if (relationId !== null && relationId !== undefined && relationId !== '') {
      return String(relationId);
    }
  }

  return '';
}

function normalizeText(value: unknown): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function resolveTipoBemNome(option: Record<string, unknown>, lookups: Record<string, Record<string, unknown>[]>): string {
  const tipos = lookups.tipos_bens ?? [];
  const byId = tipos.find((tipo) => String(tipo.id ?? '') === String(option.tipo_bem_id ?? ''));
  const nome = byId?.nome ?? byId?.tipo_bem ?? option.tipo_bem ?? option.nome_regra ?? option.nome;
  return normalizeText(nome ?? '');
}

function isResponsavelAtivo(option: Record<string, unknown>): boolean {
  const status = String(option.status ?? '')
    .trim()
    .toLowerCase();
  return status === '' || status === 'ativo';
}

function filterResponsavelByDepartamento(
  option: Record<string, unknown>,
  filialId: string | undefined,
  departamentoId: string | undefined,
): boolean {
  if (!filialId || !departamentoId) {
    return false;
  }

  return (
    isResponsavelAtivo(option) &&
    getLookupId(option, 'filial_id') === String(filialId) &&
    getLookupId(option, 'departamento_id') === String(departamentoId)
  );
}

export const moduleCrudConfig: Record<string, ModuleConfig> = {
  responsaveis: {
    key: 'responsaveis',
    label: 'Responsáveis',
    summary: 'Gestão de responsáveis patrimoniais',
    endpoint: 'responsaveis',
    createLabel: 'Novo responsável',
    emptyMessage: 'Nenhum responsável cadastrado.',
    lookups: [filialLookup, departamentoLookup],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      { name: 'filial_id', label: 'Filial', type: 'select', valueType: 'number', lookupKey: 'filiais', required: true, clearOnChange: ['departamento_id'] },
      { name: 'departamento_id', label: 'Departamento', type: 'select', valueType: 'number', lookupKey: 'departamentos', required: true, disabled: (form) => !form.filial_id, filterOption: (option, form) => String(option.filial_id ?? '') === String(form.filial_id ?? '') },
      { name: 'nome', label: 'Nome', type: 'text', required: true },
      { name: 'telefone', label: 'Contato telefônico', type: 'text' },
      { name: 'email', label: 'E-mail', type: 'email' },
      { name: 'cpf', label: 'CPF', type: 'text' },
      { name: 'cargo', label: 'Cargo', type: 'text' },
      { name: 'status', label: 'Status', type: 'select', defaultValue: 'ativo', options: [{ value: 'ativo', label: 'Ativo' }, { value: 'inativo', label: 'Inativo' }] },
    ],
    columns: [
      {
        label: 'Responsável',
        render: (item) => primaryCell(item.nome, `ID ${item.id}`),
      },
      {
        label: 'Filial',
        render: (item, context) => context.getLookupLabel('filiais', item.filial_id),
      },
      {
        label: 'Departamento',
        render: (item, context) => context.getLookupLabel('departamentos', item.departamento_id),
      },
      {
        label: 'Contato',
        render: (item) => primaryCell(item.email ?? 'Sem e-mail', item.telefone ?? 'Sem telefone'),
      },
      {
        label: 'Status',
        render: (item) => String(item.status ?? 'Sem status'),
      },
    ],
  },
  bens: {
    key: 'bens',
    label: 'Bens Patrimoniais',
    summary: 'Cadastro de bens patrimoniais tangíveis',
    endpoint: 'bens',
    createLabel: 'Novo bem',
    emptyMessage: 'Nenhum bem patrimonial cadastrado.',
    modalMaxWidthClassName: 'admin-modal-shell--md',
    steppedBodyMinHeightClassName: 'min-h-[300px] lg:min-h-[320px]',
    lookups: [filialLookup, unidadeLookup, departamentoLookup, localLookup, responsavelLookup, tipoBemLookup, tiposProdutoLookup, plaquetaDisponivelLookup, regraDepreciacaoLookup],
    steps: [
      {
        key: 'estrutura',
        label: 'Estrutura',
        description: 'Defina a localização organizacional e o responsável do ativo.',
        fields: ['filial_id', 'unidade_administrativa_id', 'departamento_id', 'local_id', 'responsavel_id'],
        compactSummary: true,
        formGridClassName: 'sm:grid-cols-2 xl:grid-cols-3',
      },
      {
        key: 'identificacao',
        label: 'Identificação',
        description: 'Selecione o tipo do bem e preencha as informações principais do item.',
        fields: [
          'categoria',
          'tipo_produto_id',
          'numero_tombo',
          'numero_serie',
          'descricao',
          'marca',
          'modelo',
          'processador',
          'memoria_ram',
          'armazenamento',
          'sistema_operacional',
          'tamanho_tela',
          'placa_veiculo',
          'ano_fabricacao',
          'combustivel',
          'material',
          'dimensoes',
          'capacidade',
          'potencia',
          'ergonomica',
          'voltagem',
        ],
        compactSummary: true,
        formGridClassName: 'sm:grid-cols-2 xl:grid-cols-3',
      },
      {
        key: 'valores',
        label: 'Valores e status',
        description: 'Diga se o bem foi comprado ou recebido em doação, quando e quanto vale.',
        fields: ['forma_aquisicao', 'doador', 'data_aquisicao', 'moeda', 'valor_moeda', 'cotacao', 'valor_aquisicao', 'data_inicio_uso', 'valor_residual', 'vida_util_anos', 'status_bem', 'estado_conservacao', 'conta_contabil', 'centro_custo'],
        compactSummary: true,
        formGridClassName: 'sm:grid-cols-2 xl:grid-cols-3',
      },
      {
        key: 'anexos',
        label: 'Anexos',
        description: 'Envie imagens do bem e a Nota Fiscal em PDF ou XML.',
        fields: [],
        compactSummary: true,
        formGridClassName: 'grid-cols-1',
      },
    ],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      { name: 'filial_id', label: 'Filial', type: 'select', valueType: 'number', lookupKey: 'filiais', clearOnChange: ['unidade_administrativa_id', 'departamento_id', 'local_id', 'responsavel_id'] },
      { name: 'unidade_administrativa_id', label: 'Unidade administrativa', type: 'select', valueType: 'number', lookupKey: 'unidades', clearOnChange: ['departamento_id', 'local_id'], disabled: (form) => !form.filial_id, filterOption: (option, form) => String(option.filial_id ?? '') === String(form.filial_id ?? '') },
      { name: 'departamento_id', label: 'Departamento', type: 'select', valueType: 'number', lookupKey: 'departamentos', clearOnChange: ['local_id', 'responsavel_id'], disabled: (form) => !form.unidade_administrativa_id, filterOption: (option, form) => String(option.filial_id ?? '') === String(form.filial_id ?? '') && String(option.unidade_administrativa_id ?? '') === String(form.unidade_administrativa_id ?? '') },
      { name: 'local_id', label: 'Local', type: 'select', valueType: 'number', lookupKey: 'locais', disabled: (form) => !form.departamento_id, filterOption: (option, form) => String(option.filial_id ?? '') === String(form.filial_id ?? '') && String(option.unidade_administrativa_id ?? '') === String(form.unidade_administrativa_id ?? '') && String(option.departamento_id ?? '') === String(form.departamento_id ?? '') },
      {
        name: 'responsavel_id',
        label: 'Responsável',
        type: 'select',
        valueType: 'number',
        lookupKey: 'responsaveis',
        disabled: (form) => !form.departamento_id,
        filterOption: (option, form) =>
          filterResponsavelByDepartamento(option, form.filial_id, form.departamento_id),
      },
      {
        name: 'numero_tombo',
        label: 'Número da plaqueta',
        type: 'select',
        required: true,
        lookupKey: 'plaquetas_disponiveis',
        lookupValueKey: 'numero_plaqueta',
        placeholder: 'Selecione a plaqueta disponível',
        disabled: (form) => !form.filial_id,
        filterOption: (option, form) => {
          const numeroOpcao = String(option.numero_plaqueta ?? option.codigo_plaqueta ?? '');
          const numeroSelecionado = String(form.numero_tombo ?? '');
          const statusOpcao = String(option.status ?? '').toUpperCase();
          const opcaoSemFilial = option.filial_id === null || option.filial_id === undefined || String(option.filial_id ?? '').trim() === '';
          const mesmaFilial = !form.filial_id || opcaoSemFilial || String(option.filial_id ?? '') === String(form.filial_id ?? '');
          const disponivel = option.bem_patrimonial_id === null || option.bem_patrimonial_id === undefined;
          const statusPermitido = ['EM_ESTOQUE', 'GERADA', 'VINCULADA', 'APLICADA'].includes(statusOpcao);
          return mesmaFilial && statusPermitido && (disponivel || (numeroSelecionado !== '' && numeroOpcao === numeroSelecionado));
        },
        visibleWhen: (form) => Boolean(form.categoria),
      },
      { name: 'numero_serie', label: 'Número de Série / Tag Service', type: 'text', visibleWhen: (form) => Boolean(form.categoria) },
      { name: 'descricao', label: 'Descrição', type: 'textarea', required: true, visibleWhen: (form) => Boolean(form.categoria) },
      {
        name: 'categoria',
        label: 'Tipo do bem',
        type: 'select',
        lookupKey: 'tipos_bens',
        lookupValueKey: 'nome',
        options: [
          { value: 'Equipamentos', label: 'Equipamentos' },
          { value: 'Informática', label: 'Informática' },
          { value: 'Mobiliário', label: 'Mobiliário' },
          { value: 'Utensílios', label: 'Utensílios' },
          { value: 'Veículos', label: 'Veículos' },
          { value: 'Imóveis', label: 'Imóveis' },
        ],
        required: true,
        clearOnChange: [
          'subtipo_equipamento',
          'subtipo_informatica',
          'subtipo_mobiliario',
          'subtipo_utensilio',
          'subtipo_veiculo',
          'subtipo_generico',
          'processador',
          'memoria_ram',
          'armazenamento',
          'sistema_operacional',
          'tamanho_tela',
          'placa_veiculo',
          'ano_fabricacao',
          'combustivel',
          'material',
          'dimensoes',
          'capacidade',
          'potencia',
          'ergonomica',
          'voltagem',
        ],
      },
      {
        name: 'tipo_produto_id',
        label: 'Produto',
        type: 'select',
        valueType: 'number',
        lookupKey: 'tipos_produtos',
        placeholder: 'Selecione o produto',
        helpText: 'Pode mudar a taxa de depreciação.',
        visibleWhen: (form) => Boolean(form.categoria),
        filterOption: (option, form, lookups) => {
          const categoria = normalizeText(form.categoria ?? '');
          if (!categoria) return false;
          const tipoNome = resolveTipoBemNome(option, lookups);
          /* Produto sem tipo de bem amarrado aparece para todos: e cadastro
             antigo, e esconder deixaria a pessoa sem opcao. */
          return tipoNome === '' || tipoNome === categoria || categoria.includes(tipoNome) || tipoNome.includes(categoria);
        },
      },
      { name: 'marca', label: 'Marca', type: 'text', visibleWhen: (form) => Boolean(form.categoria) },
      { name: 'modelo', label: 'Modelo', type: 'text', visibleWhen: (form) => Boolean(form.categoria) },
      {
        name: 'subtipo_equipamento',
        label: 'Produto de equipamento',
        type: 'select',
        placeholder: 'Selecione o produto',
        lookupKey: 'tipos_produtos',
        visibleWhen: (form) => String(form.categoria ?? '').toLowerCase().includes('equip'),
        filterOption: (option, form, lookups) => {
          const categoria = normalizeText(form.categoria ?? '');
          if (!categoria) return false;
          const tipoNome = resolveTipoBemNome(option, lookups);
          return categoria.includes('equip') && (tipoNome === categoria || tipoNome.includes('equip') || categoria.includes(tipoNome));
        },
        options: [
          { value: 'Projetor', label: 'Projetor' },
          { value: 'Nobreak', label: 'Nobreak' },
          { value: 'Ar-condicionado', label: 'Ar-condicionado' },
          { value: 'Ferramenta elétrica', label: 'Ferramenta elétrica' },
          { value: 'Outro equipamento', label: 'Outro equipamento' },
        ],
      },
      {
        name: 'subtipo_informatica',
        label: 'Produto de informática',
        type: 'select',
        placeholder: 'Selecione o produto',
        lookupKey: 'tipos_produtos',
        visibleWhen: (form) => String(form.categoria ?? '').toLowerCase().includes('inform'),
        filterOption: (option, form, lookups) => {
          const categoria = normalizeText(form.categoria ?? '');
          if (!categoria) return false;
          const tipoNome = resolveTipoBemNome(option, lookups);
          const matchesTipo = tipoNome === categoria || tipoNome.includes('inform') || categoria.includes(tipoNome);
          return categoria.includes('inform') && matchesTipo;
        },
        options: [
          { value: 'Computador', label: 'Computador' },
          { value: 'Notebook', label: 'Notebook' },
          { value: 'Monitor', label: 'Monitor' },
          { value: 'Impressora', label: 'Impressora' },
          { value: 'Servidor', label: 'Servidor' },
          { value: 'Equipamento de rede', label: 'Equipamento de rede' },
        ],
      },
      {
        name: 'subtipo_mobiliario',
        label: 'Produto de mobiliário',
        type: 'select',
        placeholder: 'Selecione o produto',
        lookupKey: 'tipos_produtos',
        visibleWhen: (form) => String(form.categoria ?? '').toLowerCase().includes('mobili'),
        filterOption: (option, form, lookups) => {
          const categoria = normalizeText(form.categoria ?? '');
          if (!categoria) return false;
          const tipoNome = resolveTipoBemNome(option, lookups);
          return categoria.includes('mobili') && (tipoNome === categoria || tipoNome.includes('mobili') || categoria.includes(tipoNome));
        },
        options: [
          { value: 'Cadeira', label: 'Cadeira' },
          { value: 'Mesa', label: 'Mesa' },
          { value: 'Armário', label: 'Armário' },
          { value: 'Estante', label: 'Estante' },
          { value: 'Bancada', label: 'Bancada' },
        ],
      },
      {
        name: 'subtipo_utensilio',
        label: 'Produto de utensílio',
        type: 'select',
        placeholder: 'Selecione o produto',
        lookupKey: 'tipos_produtos',
        visibleWhen: (form) => String(form.categoria ?? '').toLowerCase().includes('utens'),
        filterOption: (option, form, lookups) => {
          const categoria = normalizeText(form.categoria ?? '');
          if (!categoria) return false;
          const tipoNome = resolveTipoBemNome(option, lookups);
          return categoria.includes('utens') && (tipoNome === categoria || tipoNome.includes('utens') || categoria.includes(tipoNome));
        },
        options: [
          { value: 'Copa/Cozinha', label: 'Copa/Cozinha' },
          { value: 'Limpeza', label: 'Limpeza' },
          { value: 'Escritório', label: 'Escritório' },
          { value: 'Ferramenta manual', label: 'Ferramenta manual' },
          { value: 'Outro utensílio', label: 'Outro utensílio' },
        ],
      },
      {
        name: 'subtipo_veiculo',
        label: 'Tipo de veículo',
        type: 'select',
        placeholder: 'Selecione o veículo',
        lookupKey: 'tipos_produtos',
        visibleWhen: (form) => String(form.categoria ?? '').toLowerCase().includes('veic'),
        filterOption: (option, form, lookups) => {
          const categoria = normalizeText(form.categoria ?? '');
          if (!categoria) return false;
          const tipoNome = resolveTipoBemNome(option, lookups);
          return categoria.includes('veic') && (tipoNome === categoria || tipoNome.includes('veic') || categoria.includes(tipoNome));
        },
        options: [
          { value: 'Carro', label: 'Carro' },
          { value: 'Moto', label: 'Moto' },
          { value: 'Van', label: 'Van' },
          { value: 'Caminhão', label: 'Caminhão' },
          { value: 'Ônibus', label: 'Ônibus' },
        ],
      },
      {
        name: 'subtipo_generico',
        label: 'Produto',
        type: 'text',
        placeholder: 'Ex.: Projetor, ferramenta, utensílio...',
        visibleWhen: (form) => {
          const categoria = String(form.categoria ?? '').toLowerCase();
          return categoria !== '' && !categoria.includes('inform') && !categoria.includes('mobili') && !categoria.includes('veic');
        },
      },
      {
        name: 'processador',
        label: 'Processador',
        type: 'text',
        visibleWhen: (form) => {
          const categoria = String(form.categoria ?? '').toLowerCase();
          const subtipo = String(form.subtipo_informatica ?? '').toLowerCase();
          if (!categoria.includes('inform')) return false;
          return subtipo === '' || subtipo === 'computador' || subtipo === 'notebook' || subtipo === 'servidor';
        },
      },
      {
        name: 'memoria_ram',
        label: 'Memória RAM',
        type: 'text',
        placeholder: 'Ex.: 16 GB',
        visibleWhen: (form) => {
          const categoria = String(form.categoria ?? '').toLowerCase();
          const subtipo = String(form.subtipo_informatica ?? '').toLowerCase();
          if (!categoria.includes('inform')) return false;
          return subtipo === '' || subtipo === 'computador' || subtipo === 'notebook' || subtipo === 'servidor';
        },
      },
      {
        name: 'armazenamento',
        label: 'Armazenamento',
        type: 'text',
        placeholder: 'Ex.: SSD 512 GB',
        visibleWhen: (form) => {
          const categoria = String(form.categoria ?? '').toLowerCase();
          const subtipo = String(form.subtipo_informatica ?? '').toLowerCase();
          if (!categoria.includes('inform')) return false;
          return subtipo === '' || subtipo === 'computador' || subtipo === 'notebook' || subtipo === 'servidor';
        },
      },
      {
        name: 'sistema_operacional',
        label: 'Sistema operacional',
        type: 'text',
        visibleWhen: (form) => {
          const categoria = String(form.categoria ?? '').toLowerCase();
          const subtipo = String(form.subtipo_informatica ?? '').toLowerCase();
          if (!categoria.includes('inform')) return false;
          return subtipo === '' || subtipo === 'computador' || subtipo === 'notebook' || subtipo === 'servidor';
        },
      },
      {
        name: 'tamanho_tela',
        label: 'Tamanho da tela',
        type: 'text',
        placeholder: 'Ex.: 15,6"',
        visibleWhen: (form) => {
          const categoria = String(form.categoria ?? '').toLowerCase();
          const subtipo = String(form.subtipo_informatica ?? '').toLowerCase();
          if (!categoria.includes('inform')) return false;
          return subtipo === '' || subtipo === 'notebook' || subtipo === 'monitor';
        },
      },
      { name: 'placa_veiculo', label: 'Placa do veículo', type: 'text', visibleWhen: (form) => String(form.categoria ?? '').toLowerCase().includes('veic') },
      { name: 'ano_fabricacao', label: 'Ano de fabricação', type: 'number', visibleWhen: (form) => String(form.categoria ?? '').toLowerCase().includes('veic') },
      { name: 'combustivel', label: 'Combustível', type: 'text', visibleWhen: (form) => String(form.categoria ?? '').toLowerCase().includes('veic') },
      { name: 'material', label: 'Material', type: 'text', visibleWhen: (form) => { const categoria = String(form.categoria ?? '').toLowerCase(); return categoria.includes('mobili') || categoria.includes('utens'); } },
      { name: 'dimensoes', label: 'Dimensões', type: 'text', placeholder: 'Ex.: 120x60x75 cm', visibleWhen: (form) => { const categoria = String(form.categoria ?? '').toLowerCase(); return categoria.includes('mobili') || categoria.includes('utens'); } },
      { name: 'capacidade', label: 'Capacidade', type: 'text', placeholder: 'Ex.: 20 L, 150 kg, 8 lugares', visibleWhen: (form) => { const categoria = String(form.categoria ?? '').toLowerCase(); return categoria.includes('mobili') || categoria.includes('utens') || categoria.includes('equip'); } },
      { name: 'potencia', label: 'Potência', type: 'text', placeholder: 'Ex.: 750 W', visibleWhen: (form) => { const categoria = String(form.categoria ?? '').toLowerCase(); return categoria.includes('inform') || categoria.includes('equip') || categoria.includes('utens'); } },
      { name: 'ergonomica', label: 'Ergonômica', type: 'select', options: [{ value: 'Sim', label: 'Sim' }, { value: 'Não', label: 'Não' }], visibleWhen: (form) => String(form.subtipo_mobiliario ?? '').toLowerCase() === 'cadeira' },
      {
        name: 'voltagem',
        label: 'Voltagem',
        type: 'checkbox-group',
        options: [
          { value: '110V', label: '110V' },
          { value: '220V', label: '220V' },
          { value: 'BI_VOLTS', label: 'Bi Volts' },
        ],
        visibleWhen: (form) => {
          const categoria = String(form.categoria ?? '').toLowerCase();
          return categoria.includes('inform') || categoria.includes('equip') || categoria.includes('utens');
        },
      },
      {
        name: 'forma_aquisicao',
        label: 'Como o bem chegou',
        type: 'select',
        defaultValue: 'COMPRA',
        options: [{ value: 'COMPRA', label: 'Compra' }, { value: 'DOACAO_RECEBIDA', label: 'Doação recebida' }],
        helpText: 'Doação soma no patrimônio, não no gasto.',
      },
      {
        name: 'doador',
        label: 'Quem doou',
        type: 'text',
        placeholder: 'Nome da pessoa ou empresa',
        visibleWhen: (form) => form.forma_aquisicao === 'DOACAO_RECEBIDA',
      },
      { name: 'data_aquisicao', label: 'Data de aquisição', type: 'date', helpText: 'Data da nota ou do recebimento.' },
      { name: 'moeda', label: 'Moeda', type: 'select', defaultValue: 'BRL', options: MOEDAS },
      {
        name: 'valor_moeda',
        label: 'Valor na moeda da compra',
        type: 'money',
        simbolo: (form) => simboloDaMoeda(form.moeda),
        visibleWhen: (form) => moedaEstrangeira(form.moeda),
      },
      {
        name: 'cotacao',
        label: 'Cotação do dia da compra',
        type: 'money',
        casas: 6,
        placeholder: 'Ex.: 5,40',
        helpText: 'Quantos reais vale 1 unidade da moeda.',
        visibleWhen: (form) => moedaEstrangeira(form.moeda),
      },
      {
        name: 'valor_aquisicao',
        label: 'Valor de aquisição em reais',
        type: 'money',
        disabled: (form) => moedaEstrangeira(form.moeda),
        helpText: 'Preço de uma unidade. Doação: valor estimado.',
      },
      { name: 'valor_residual', label: 'Valor residual (automático)', type: 'money', readOnly: true },
      {
        name: 'data_inicio_uso',
        label: 'Início de uso',
        type: 'date',
        helpText: 'A depreciação começa aqui. Vazio: data de aquisição.',
      },
      {
        name: 'conta_contabil',
        label: 'Conta contábil',
        type: 'text',
        placeholder: 'Ex.: 1.2.3.01.001',
        helpText: 'Para o lançamento contábil.',
      },
      {
        name: 'centro_custo',
        label: 'Centro de custo',
        type: 'text',
        placeholder: 'Ex.: ADM-01',
      },
      { name: 'vida_util_anos', label: 'Vida útil (anos) (automático)', type: 'number', valueType: 'number', readOnly: true },
      { name: 'status_bem', label: 'Status do bem', type: 'text', defaultValue: 'ativo' },
      { name: 'estado_conservacao', label: 'Estado de conservação', type: 'select', defaultValue: 'Novo', options: [{ value: 'Novo', label: 'Novo' }, { value: 'Usado', label: 'Usado' }] },
    ],
    columns: [
      {
        label: 'Bem',
        render: (item, context) => (
          <button type="button" className="abre-ficha" title="Ver a ficha do bem" onClick={() => context.abrir(item)}>
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--nc-surface-elevated)]">
              {item.imagem_principal_url ? (
                <img src={String(item.imagem_principal_url)} alt={String(item.nome ?? 'Bem patrimonial')} className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center px-1 text-center text-[10px] leading-tight font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
                  Sem foto
                </div>
              )}
            </div>
            {primaryCell(item.nome, `Tombo ${item.numero_tombo ?? 'Sem tombo'} | ID ${item.id}`)}
          </button>
        ),
      },
      {
        label: 'Estrutura',
        render: (item, context) =>
          primaryCell(context.getLookupLabel('filiais', item.filial_id), `${context.getLookupLabel('unidades', item.unidade_administrativa_id)} / ${context.getLookupLabel('departamentos', item.departamento_id)}`),
      },
      {
        label: 'Local / Responsável',
        render: (item, context) =>
          primaryCell(context.getLookupLabel('locais', item.local_id), item.responsavel_id ? context.getLookupLabel('responsaveis', item.responsavel_id) : 'Sem responsável'),
      },
      {
        label: 'Valores do ativo',
        render: (item) =>
          primaryCell(
            `${formatCurrency(item.valor_aquisicao)}${item.forma_aquisicao === 'DOACAO_RECEBIDA' ? ' (doação)' : ''}`,
            `${moedaEstrangeira(item.moeda) ? `${simboloDaMoeda(item.moeda)} ${formatarValor(String(item.valor_moeda ?? ''))} | ` : ''}Residual ${formatCurrency(item.valor_residual)}${item.vida_util_anos ? ` | Vida útil ${item.vida_util_anos} anos` : ''}`,
          ),
      },
      {
        label: 'Status',
        render: (item) => primaryCell(item.status_bem, item.estado_conservacao),
      },
      {
        label: 'Depreciação',
        render: (item, context) => (
          <button
            type="button"
            onClick={() => context.abrir(item)}
            className="inline-flex items-center whitespace-nowrap rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-3 py-1 text-[11px] max-md:min-h-[44px] max-md:px-4 max-md:text-[13px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent-deep)]"
          >
            Ver depreciação
          </button>
        ),
      },
    ],
  },
  plaquetas: {
    key: 'plaquetas',
    label: 'Plaquetas',
    summary: 'Controle de plaquetas e QR Code',
    endpoint: 'plaquetas',
    createLabel: 'Nova plaqueta',
    emptyMessage: 'Nenhuma plaqueta cadastrada.',
    lookups: [filialLookup, bemLookup],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      { name: 'filial_id', label: 'Filial', type: 'select', valueType: 'number', lookupKey: 'filiais', clearOnChange: ['bem_patrimonial_id'] },
      { name: 'bem_patrimonial_id', label: 'Bem patrimonial', type: 'select', valueType: 'number', lookupKey: 'bens', disabled: (form) => !form.filial_id, filterOption: (option, form) => !form.filial_id || String(option.filial_id ?? '') === String(form.filial_id ?? '') },
      { name: 'status', label: 'Status', type: 'select', defaultValue: 'GERADA', options: [{ value: 'GERADA', label: 'GERADA' }, { value: 'APLICADA', label: 'APLICADA' }, { value: 'INATIVA', label: 'INATIVA' }, { value: 'SUBSTITUIDA', label: 'SUBSTITUIDA' }] },
      { name: 'data_geracao', label: 'Data de geração', type: 'date' },
      { name: 'data_aplicacao', label: 'Data de aplicação', type: 'date' },
      { name: 'observacoes', label: 'Observações', type: 'textarea' },
    ],
    columns: [
      {
        label: 'Plaqueta',
        render: (item) => primaryCell(`Patrimônio ${item.numero_plaqueta ?? item.codigo_plaqueta ?? 'Sem número'}`, `ID ${item.id}`),
      },
      {
        label: 'Bem',
        render: (item, context) => context.getLookupLabel('bens', item.bem_patrimonial_id),
      },
      {
        label: 'Filial',
        render: (item, context) => context.getLookupLabel('filiais', item.filial_id),
      },
      {
        label: 'Código de barras',
        render: (item) => (
          <div>
            <p className="font-semibold">{String(item.codigo_barras_conteudo ?? 'Sem código')}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <a
                href={`/patrimonio/etiqueta?ids=${item.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-3 py-1 text-[11px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent-deep)]"
              >
                Etiqueta
              </a>
              <a
                href={`/patrimonio/consulta?codigo=${encodeURIComponent(String(item.codigo_barras_conteudo ?? item.codigo_plaqueta ?? ''))}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-3 py-1 text-[11px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent-deep)]"
              >
                Consulta
              </a>
            </div>
          </div>
        ),
      },
      {
        label: 'Status',
        render: (item) => primaryCell(item.status, formatDate(item.data_aplicacao) ?? formatDate(item.data_geracao) ?? 'Sem datas'),
      },
    ],
  },
  inventarios: {
    key: 'inventarios',
    label: 'Inventários',
    summary: 'Planejamento e execução de inventários patrimoniais',
    endpoint: 'inventarios',
    createLabel: 'Novo inventário',
    emptyMessage: 'Nenhum inventário cadastrado.',
    lookups: [filialLookup],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      { name: 'filial_id', label: 'Filial', type: 'select', valueType: 'number', lookupKey: 'filiais' },
      { name: 'nome', label: 'Nome do inventário', type: 'text' },
      { name: 'data_inicio', label: 'Data de início', type: 'date' },
      { name: 'data_fim', label: 'Data de fim', type: 'date' },
      { name: 'status', label: 'Status', type: 'select', defaultValue: 'ABERTO', options: [{ value: 'ABERTO', label: 'Aberto' }, { value: 'EM_ANDAMENTO', label: 'Em andamento' }, { value: 'FINALIZADO', label: 'Finalizado' }] },
    ],
    columns: [
      {
        label: 'Inventário',
        render: (item) => primaryCell(item.nome, `ID ${item.id}`),
      },
      {
        label: 'Filial',
        render: (item, context) => context.getLookupLabel('filiais', item.filial_id),
      },
      {
        label: 'Período',
        render: (item) => primaryCell(formatDate(item.data_inicio) ?? 'Sem início', formatDate(item.data_fim) ?? 'Sem fim'),
      },
      {
        label: 'Status',
        render: (item) => STATUS_INVENTARIO_LABEL[String(item.status)] ?? String(item.status ?? 'Sem status'),
      },
      {
        label: 'Contagem',
        render: (item) => (
          <a
            href={`/dashboard/inventario/${item.id}/contagem`}
            className="inline-flex items-center whitespace-nowrap rounded-full bg-[var(--accent)] px-3 py-1 text-[11px] max-md:min-h-[44px] max-md:px-4 max-md:text-[13px] font-semibold text-white transition hover:opacity-90"
          >
            {String(item.status ?? '') === 'FINALIZADO' ? 'Ver contagem' : 'Contar em campo'}
          </a>
        ),
      },
    ],
  },
  'transferencias-bens': {
    key: 'transferencias-bens',
    label: 'Transferências',
    summary: 'Transferências patrimoniais entre locais',
    endpoint: 'transferencias-bens',
    createLabel: 'Nova transferência',
    emptyMessage: 'Nenhuma transferência cadastrada.',
    lookups: [filialLookup, bemLookup, responsavelLookup, unidadeLookup, departamentoLookup, localLookup],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      { name: 'filial_id', label: 'Filial', type: 'select', valueType: 'number', lookupKey: 'filiais', clearOnChange: ['bem_patrimonial_id', 'origem_unidade_administrativa_id', 'origem_departamento_id', 'origem_local_id', 'origem_responsavel_id', 'destino_unidade_administrativa_id', 'destino_departamento_id', 'destino_local_id', 'destino_responsavel_id'] },
      { name: 'bem_patrimonial_id', label: 'Bem patrimonial', type: 'select', valueType: 'number', lookupKey: 'bens', clearOnChange: ['origem_unidade_administrativa_id', 'origem_departamento_id', 'origem_local_id', 'origem_responsavel_id'], disabled: (form) => !form.filial_id, filterOption: (option, form) => !form.filial_id || String(option.filial_id ?? '') === String(form.filial_id ?? '') },
      { name: 'origem_unidade_administrativa_id', label: 'Origem unidade', type: 'select', valueType: 'number', lookupKey: 'unidades', clearOnChange: ['origem_departamento_id', 'origem_local_id'], filterOption: (option, form) => !form.filial_id || String(option.filial_id ?? '') === String(form.filial_id ?? '') },
      { name: 'origem_departamento_id', label: 'Origem departamento', type: 'select', valueType: 'number', lookupKey: 'departamentos', clearOnChange: ['origem_local_id'], disabled: (form) => !form.origem_unidade_administrativa_id, filterOption: (option, form) => String(option.filial_id ?? '') === String(form.filial_id ?? '') && String(option.unidade_administrativa_id ?? '') === String(form.origem_unidade_administrativa_id ?? '') },
      { name: 'origem_local_id', label: 'Origem local', type: 'select', valueType: 'number', lookupKey: 'locais', disabled: (form) => !form.origem_departamento_id, filterOption: (option, form) => String(option.filial_id ?? '') === String(form.filial_id ?? '') && String(option.unidade_administrativa_id ?? '') === String(form.origem_unidade_administrativa_id ?? '') && String(option.departamento_id ?? '') === String(form.origem_departamento_id ?? '') },
      {
        name: 'origem_responsavel_id',
        label: 'Responsável de origem',
        type: 'select',
        valueType: 'number',
        lookupKey: 'responsaveis',
        disabled: () => true,
        filterOption: (option, form) =>
          filterResponsavelByDepartamento(option, form.filial_id, form.origem_departamento_id),
      },
      { name: 'destino_unidade_administrativa_id', label: 'Destino unidade', type: 'select', valueType: 'number', lookupKey: 'unidades', clearOnChange: ['destino_departamento_id', 'destino_local_id'], filterOption: (option, form) => !form.filial_id || String(option.filial_id ?? '') === String(form.filial_id ?? '') },
      { name: 'destino_departamento_id', label: 'Destino departamento', type: 'select', valueType: 'number', lookupKey: 'departamentos', clearOnChange: ['destino_local_id', 'destino_responsavel_id'], disabled: (form) => !form.destino_unidade_administrativa_id, filterOption: (option, form) => String(option.filial_id ?? '') === String(form.filial_id ?? '') && String(option.unidade_administrativa_id ?? '') === String(form.destino_unidade_administrativa_id ?? '') },
      { name: 'destino_local_id', label: 'Destino local', type: 'select', valueType: 'number', lookupKey: 'locais', disabled: (form) => !form.destino_departamento_id, filterOption: (option, form) => String(option.filial_id ?? '') === String(form.filial_id ?? '') && String(option.unidade_administrativa_id ?? '') === String(form.destino_unidade_administrativa_id ?? '') && String(option.departamento_id ?? '') === String(form.destino_departamento_id ?? '') },
      {
        name: 'destino_responsavel_id',
        label: 'Responsável de destino',
        type: 'select',
        valueType: 'number',
        lookupKey: 'responsaveis',
        disabled: (form) => !form.destino_departamento_id,
        filterOption: (option, form) =>
          filterResponsavelByDepartamento(option, form.filial_id, form.destino_departamento_id),
      },
      { name: 'atualizar_responsavel_bem', label: 'O bem passa para o novo responsável?', type: 'select', defaultValue: '1', helpText: 'Sim: ele sai do termo de entrega da pessoa anterior.', options: [{ value: '1', label: 'Sim' }, { value: '0', label: 'Não' }] },
      { name: 'data_transferencia', label: 'Data da transferência', type: 'date' },
      { name: 'motivo', label: 'Motivo', type: 'text' },
      { name: 'observacoes', label: 'Observações', type: 'textarea' },
    ],
    columns: [
      { label: 'Transferência', render: (item, context) => primaryCell(context.getLookupLabel('bens', item.bem_patrimonial_id), `ID ${item.id} | ${formatDate(item.data_transferencia) ?? 'Sem data'}`) },
      { label: 'Origem', render: (item, context) => primaryCell(context.getLookupLabel('unidades', item.origem_unidade_administrativa_id), `${context.getLookupLabel('departamentos', item.origem_departamento_id)} / ${context.getLookupLabel('locais', item.origem_local_id)} • ${context.getLookupLabel('responsaveis', item.origem_responsavel_id)}`) },
      { label: 'Destino', render: (item, context) => primaryCell(context.getLookupLabel('unidades', item.destino_unidade_administrativa_id), `${context.getLookupLabel('departamentos', item.destino_departamento_id)} / ${context.getLookupLabel('locais', item.destino_local_id)} • ${item.destino_responsavel_id ? context.getLookupLabel('responsaveis', item.destino_responsavel_id) : 'Sem responsável'}`) },
      { label: 'Motivo', render: (item) => primaryCell(item.motivo, item.observacoes ?? 'Sem observações') },
    ],
  },
  'tipos-produtos': {
    key: 'tipos-produtos',
    label: 'Tipos de Produto',
    summary: 'Catálogo de produtos vinculados ao tipo do bem',
    endpoint: 'tipos-produtos',
    createLabel: 'Novo produto',
    emptyMessage: 'Nenhum produto cadastrado.',
    lookups: [tipoBemLookup],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      {
        name: 'tipo_bem_id',
        label: 'Tipo do bem',
        type: 'select',
        valueType: 'number',
        lookupKey: 'tipos_bens',
        required: true,
        filterOption: (option, _form, lookups) => {
          const all = Array.isArray(lookups.tipos_bens) ? lookups.tipos_bens : [];
          const currentKey =
            normalizeText(option.nome) ||
            normalizeText(option.tipo_bem) ||
            normalizeText(option.nome_regra) ||
            normalizeText(option.id);
          const firstWithKey = all.find((entry) => {
            const key =
              normalizeText(entry.nome) ||
              normalizeText(entry.tipo_bem) ||
              normalizeText(entry.nome_regra) ||
              normalizeText(entry.id);
            return key === currentKey;
          });
          return firstWithKey === option;
        },
      },
      { name: 'nome', label: 'Nome do produto', type: 'text', required: true, placeholder: 'Ex.: Computador, Cadeira, Monitor' },
      { name: 'descricao', label: 'Descrição', type: 'textarea', placeholder: 'Detalhes ou observações do produto' },
      { name: 'ativo', label: 'Status', type: 'select', defaultValue: '1', options: [{ value: '1', label: 'Ativo' }, { value: '0', label: 'Inativo' }] },
    ],
    columns: [
      { label: 'Produto', render: (item) => primaryCell(item.nome, item.descricao ?? 'Sem descrição') },
      { label: 'Tipo do bem', render: (item, context) => context.getLookupLabel('tipos_bens', item.tipo_bem_id) },
      {
        label: 'Status',
        render: (item) => {
          const raw = item.ativo;
          const ativo =
            raw === 1 ||
            raw === true ||
            String(raw ?? '').toLowerCase() === '1' ||
            String(raw ?? '').toLowerCase() === 'true';
          return (
            <span className={ativo ? 'text-[var(--ink)]' : 'text-[var(--muted)]'}>
              {ativo ? 'Ativo' : 'Inativo'}
            </span>
          );
        },
      },
    ],
  },
  'tipos-bens': {
    key: 'tipos-bens',
    label: 'Tipos de Bem Patrimonial',
    summary: 'Catálogo de tipos de bem patrimonial',
    endpoint: 'tipos-bens-patrimoniais',
    createLabel: 'Novo tipo de bem',
    emptyMessage: 'Nenhum tipo de bem cadastrado.',
    lookups: [],
    fields: [
      {
        name: 'empresa_id',
        label: 'Empresa',
        type: 'number',
        hidden: true,
        valueType: 'number',
        defaultValue: ({ empresaId }) => String(empresaId ?? ''),
      },
      { name: 'nome', label: 'Nome do tipo de bem', type: 'text', required: true, placeholder: 'Ex.: Equipamentos, Imóveis, Veículos' },
    ],
    columns: [
      { label: 'Tipo de bem', render: (item) => primaryCell(item.nome, `ID ${item.id ?? '-'}`) },
      { label: 'Criado em', render: (item) => formatDate(item.created_at) ?? 'Não informado' },
    ],
  },
  'baixas-bens': {
    key: 'baixas-bens',
    label: 'Baixas Patrimoniais',
    summary: 'Baixas formais e auditáveis de bens',
    endpoint: 'baixas-bens',
    createLabel: 'Nova baixa',
    emptyMessage: 'Nenhuma baixa patrimonial cadastrada.',
    lookups: [filialLookup, bemLookup],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      { name: 'filial_id', label: 'Filial', type: 'select', valueType: 'number', lookupKey: 'filiais', clearOnChange: ['bem_patrimonial_id'] },
      { name: 'bem_patrimonial_id', label: 'Bem patrimonial', type: 'select', valueType: 'number', lookupKey: 'bens', disabled: (form) => !form.filial_id, filterOption: (option, form) => !form.filial_id || String(option.filial_id ?? '') === String(form.filial_id ?? '') },
      { name: 'data_baixa', label: 'Data da baixa', type: 'date' },
      { name: 'motivo_baixa', label: 'Motivo da baixa', type: 'select', options: [...baixaMotivoOptions] },
      { name: 'valor_baixa', label: 'Valor da baixa', type: 'money' },
      { name: 'observacoes', label: 'Observações', type: 'textarea' },
    ],
    columns: [
      { label: 'Baixa', render: (item, context) => primaryCell(context.getLookupLabel('bens', item.bem_patrimonial_id), `ID ${item.id} | ${formatDate(item.data_baixa) ?? 'Sem data'}`) },
      { label: 'Filial', render: (item, context) => context.getLookupLabel('filiais', item.filial_id) },
      { label: 'Motivo', render: (item) => primaryCell(getBaixaMotivoLabel(item.motivo_baixa), item.valor_baixa ? `Valor ${formatCurrency(item.valor_baixa)}` : 'Sem valor informado') },
      { label: 'Observações', render: (item) => String(item.observacoes ?? 'Sem observações') },
    ],
  },
  'responsabilidade-bens': {
    key: 'responsabilidade-bens',
    label: 'Responsabilidade de Bens',
    summary: 'Histórico de atribuição de responsabilidade',
    endpoint: 'responsabilidade-bens',
    createLabel: 'Nova responsabilidade',
    emptyMessage: 'Nenhum histórico de responsabilidade cadastrado.',
    lookups: [filialLookup, bemLookup, responsavelLookup],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      { name: 'filial_id', label: 'Filial', type: 'select', valueType: 'number', lookupKey: 'filiais', clearOnChange: ['bem_patrimonial_id', 'responsavel_id'] },
      { name: 'bem_patrimonial_id', label: 'Bem patrimonial', type: 'select', valueType: 'number', lookupKey: 'bens', clearOnChange: ['responsavel_id'], disabled: (form) => !form.filial_id, filterOption: (option, form) => !form.filial_id || String(option.filial_id ?? '') === String(form.filial_id ?? '') },
      {
        name: 'responsavel_id',
        label: 'Responsável',
        type: 'select',
        valueType: 'number',
        lookupKey: 'responsaveis',
        disabled: (form) => !form.bem_patrimonial_id,
        filterOption: (option, form, lookups) => {
          const bemSelecionado = (lookups.bens ?? []).find(
            (bem) => String(bem.id ?? '') === String(form.bem_patrimonial_id ?? ''),
          );

          if (!form.filial_id || !bemSelecionado) {
            return false;
          }

          return filterResponsavelByDepartamento(
            option,
            String(form.filial_id ?? ''),
            String(bemSelecionado.departamento_id ?? ''),
          );
        },
      },
      { name: 'data_inicio', label: 'Data de início', type: 'date' },
      { name: 'data_fim', label: 'Data de fim', type: 'date' },
      { name: 'observacoes', label: 'Observações', type: 'textarea' },
    ],
    columns: [
      { label: 'Bem', render: (item, context) => primaryCell(context.getLookupLabel('bens', item.bem_patrimonial_id), `ID ${item.id}`) },
      { label: 'Responsável', render: (item, context) => context.getLookupLabel('responsaveis', item.responsavel_id) },
      { label: 'Período', render: (item) => primaryCell(formatDate(item.data_inicio) ?? 'Sem início', formatDate(item.data_fim) ?? 'Em aberto') },
      { label: 'Observações', render: (item) => String(item.observacoes ?? 'Sem observações') },
    ],
  },
  'historico-localizacao-bens': {
    key: 'historico-localizacao-bens',
    label: 'Histórico de Localização',
    summary: 'Rastreabilidade de localização dos bens',
    endpoint: 'historico-localizacao-bens',
    createLabel: 'Novo histórico',
    emptyMessage: 'Nenhum histórico de localização cadastrado.',
    lookups: [filialLookup, bemLookup, unidadeLookup, departamentoLookup, localLookup],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      { name: 'filial_id', label: 'Filial', type: 'select', valueType: 'number', lookupKey: 'filiais', clearOnChange: ['bem_patrimonial_id', 'unidade_administrativa_id', 'departamento_id', 'local_id'] },
      { name: 'bem_patrimonial_id', label: 'Bem patrimonial', type: 'select', valueType: 'number', lookupKey: 'bens', disabled: (form) => !form.filial_id, filterOption: (option, form) => !form.filial_id || String(option.filial_id ?? '') === String(form.filial_id ?? '') },
      { name: 'unidade_administrativa_id', label: 'Unidade administrativa', type: 'select', valueType: 'number', lookupKey: 'unidades', clearOnChange: ['departamento_id', 'local_id'], filterOption: (option, form) => !form.filial_id || String(option.filial_id ?? '') === String(form.filial_id ?? '') },
      { name: 'departamento_id', label: 'Departamento', type: 'select', valueType: 'number', lookupKey: 'departamentos', clearOnChange: ['local_id'], disabled: (form) => !form.unidade_administrativa_id, filterOption: (option, form) => String(option.filial_id ?? '') === String(form.filial_id ?? '') && String(option.unidade_administrativa_id ?? '') === String(form.unidade_administrativa_id ?? '') },
      { name: 'local_id', label: 'Local', type: 'select', valueType: 'number', lookupKey: 'locais', disabled: (form) => !form.departamento_id, filterOption: (option, form) => String(option.filial_id ?? '') === String(form.filial_id ?? '') && String(option.unidade_administrativa_id ?? '') === String(form.unidade_administrativa_id ?? '') && String(option.departamento_id ?? '') === String(form.departamento_id ?? '') },
      { name: 'data_inicio', label: 'Data de início', type: 'date' },
      { name: 'data_fim', label: 'Data de fim', type: 'date' },
      { name: 'observacoes', label: 'Observações', type: 'textarea' },
    ],
    columns: [
      { label: 'Bem', render: (item, context) => primaryCell(context.getLookupLabel('bens', item.bem_patrimonial_id), `ID ${item.id}`) },
      { label: 'Estrutura', render: (item, context) => primaryCell(context.getLookupLabel('unidades', item.unidade_administrativa_id), `${context.getLookupLabel('departamentos', item.departamento_id)} / ${context.getLookupLabel('locais', item.local_id)}`) },
      { label: 'Período', render: (item) => primaryCell(formatDate(item.data_inicio) ?? 'Sem início', formatDate(item.data_fim) ?? 'Atual') },
      { label: 'Observações', render: (item) => String(item.observacoes ?? 'Sem observações') },
    ],
  },
  'metodos-depreciacao': {
    key: 'metodos-depreciacao',
    label: 'Métodos de Depreciação',
    summary: 'Métodos de cálculo de depreciação',
    endpoint: 'metodos-depreciacao',
    createLabel: 'Novo método',
    emptyMessage: 'Nenhum método de depreciação cadastrado.',
    fields: [
      { name: 'nome', label: 'Nome', type: 'text' },
      { name: 'codigo', label: 'Código', type: 'text' },
      { name: 'descricao', label: 'Descrição', type: 'textarea' },
    ],
    columns: [
      { label: 'Método', render: (item) => primaryCell(item.nome, `ID ${item.id}`) },
      { label: 'Código', render: (item) => String(item.codigo ?? 'Sem código') },
      { label: 'Descrição', render: (item) => String(item.descricao ?? 'Sem descrição') },
    ],
  },
  'parametros-depreciacao': {
    key: 'parametros-depreciacao',
    label: 'Parâmetros de Depreciação',
    summary: 'Parâmetros legados de depreciação (mantidos para compatibilidade)',
    endpoint: 'parametros-depreciacao',
    createLabel: 'Configurar parâmetro',
    emptyMessage: 'Nenhum parâmetro de depreciação cadastrado.',
    lookups: [metodoLookup],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      { name: 'metodo_depreciacao_id', label: 'Método de depreciação', type: 'select', valueType: 'number', lookupKey: 'metodos' },
      { name: 'vida_util_padrao', label: 'Vida útil padrão', type: 'number', valueType: 'number' },
      { name: 'taxa_padrao', label: 'Taxa padrão', type: 'number' },
    ],
    columns: [
      { label: 'Parâmetro', render: (item) => primaryCell(`Parâmetro #${item.id}`, `Empresa ${item.empresa_id ?? '-'}`) },
      { label: 'Método', render: (item, context) => context.getLookupLabel('metodos', item.metodo_depreciacao_id) },
      { label: 'Vida útil', render: (item) => `${item.vida_util_padrao ?? '-'} anos` },
      { label: 'Taxa', render: (item) => `${item.taxa_padrao ?? '-'}%` },
    ],
  },
  depreciacoes: {
    key: 'depreciacoes',
    label: 'Depreciações',
    summary: 'Registros de depreciação patrimonial',
    endpoint: 'depreciacoes',
    createLabel: 'Nova depreciação',
    allowCreate: false,
    emptyMessage: 'Nenhuma depreciação cadastrada.',
    lookups: [bemLookup, metodoLookup],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      { name: 'bem_patrimonial_id', label: 'Bem patrimonial', type: 'select', valueType: 'number', lookupKey: 'bens' },
      { name: 'metodo_depreciacao_id', label: 'Método de depreciação', type: 'select', valueType: 'number', lookupKey: 'metodos' },
      { name: 'valor_aquisicao', label: 'Valor de aquisição', type: 'money' },
      { name: 'valor_residual', label: 'Valor residual', type: 'money' },
      { name: 'vida_util_anos', label: 'Vida útil (anos)', type: 'number', valueType: 'number' },
      { name: 'data_calculo', label: 'Data do cálculo', type: 'date' },
    ],
    columns: [
      { label: 'Depreciação', render: (item, context) => primaryCell(context.getLookupLabel('bens', item.bem_patrimonial_id), `ID ${item.id} | ${formatDate(item.data_calculo) ?? 'Sem data'}`) },
      { label: 'Método', render: (item, context) => context.getLookupLabel('metodos', item.metodo_depreciacao_id) },
      { label: 'Valores', render: (item) => primaryCell(`Contábil ${item.valor_contabil ?? '-'}`, `Acumulado ${item.valor_depreciado_acumulado ?? '-'}`) },
      { label: 'Taxa anual', render: (item) => String(item.taxa_anual ?? 'Não calculada') },
    ],
  },
  conciliacoes: {
    key: 'conciliacoes',
    label: 'Conciliações',
    summary: 'Conciliação patrimonial do inventário',
    endpoint: 'conciliacoes',
    createLabel: 'Nova conciliação',
    emptyMessage: 'Nenhuma conciliação cadastrada.',
    lookups: [inventarioLookup],
    fields: [
      { name: 'inventario_id', label: 'Inventário', type: 'select', valueType: 'number', lookupKey: 'inventarios' },
      { name: 'data_conciliacao', label: 'Data da conciliação', type: 'date' },
    ],
    columns: [
      { label: 'Conciliação', render: (item, context) => primaryCell(context.getLookupLabel('inventarios', item.inventario_id), `ID ${item.id}`) },
      { label: 'Sistema / Encontrados', render: (item) => primaryCell(item.total_bens_sistema ?? '-', item.total_bens_encontrados ?? '-') },
      { label: 'Divergências', render: (item) => String(item.divergencias ?? '-') },
      { label: 'Data', render: (item) => String(formatDate(item.data_conciliacao) ?? 'Sem data') },
    ],
  },
  divergencias: {
    key: 'divergencias',
    label: 'Divergências',
    summary: 'Apontamentos de divergência do inventário',
    endpoint: 'divergencias',
    createLabel: 'Nova divergência',
    emptyMessage: 'Nenhuma divergência cadastrada.',
    lookups: [inventarioLookup, bemLookup],
    fields: [
      { name: 'inventario_id', label: 'Inventário', type: 'select', valueType: 'number', lookupKey: 'inventarios' },
      { name: 'bem_patrimonial_id', label: 'Bem patrimonial', type: 'select', valueType: 'number', lookupKey: 'bens' },
      { name: 'tipo_divergencia', label: 'Tipo de divergência', type: 'select', options: [{ value: 'NAO_ENCONTRADO', label: 'Não encontrado' }, { value: 'SEM_TOMBO', label: 'Sem tombo' }, { value: 'LOCAL_DIFERENTE', label: 'Local diferente' }, { value: 'RESPONSAVEL_DIFERENTE', label: 'Responsável diferente' }] },
      { name: 'descricao', label: 'Descrição', type: 'textarea' },
    ],
    columns: [
      { label: 'Divergência', render: (item, context) => primaryCell(context.getLookupLabel('bens', item.bem_patrimonial_id), TIPO_DIVERGENCIA_LABEL[String(item.tipo_divergencia)] ?? item.tipo_divergencia) },
      { label: 'Inventário', render: (item, context) => context.getLookupLabel('inventarios', item.inventario_id) },
      { label: 'Descrição', render: (item) => String(item.descricao ?? 'Sem descrição') },
      { label: 'Situação', render: (item, context) => <TratarDivergencia divergencia={item} onMudou={context.recarregar} /> },
    ],
  },
  auditorias: {
    key: 'auditorias',
    label: 'Auditorias',
    summary: 'Auditorias patrimoniais vinculadas ao inventário',
    endpoint: 'auditorias',
    createLabel: 'Nova auditoria',
    emptyMessage: 'Nenhuma auditoria cadastrada.',
    lookups: [inventarioLookup],
    fields: [
      { name: 'empresa_id', label: 'Empresa', type: 'number', hidden: true, valueType: 'number', defaultValue: ({ empresaId }) => String(empresaId ?? '') },
      { name: 'inventario_id', label: 'Inventário', type: 'select', valueType: 'number', lookupKey: 'inventarios' },
      { name: 'data_auditoria', label: 'Data da auditoria', type: 'date' },
      { name: 'auditor', label: 'Auditor', type: 'text' },
      { name: 'observacoes', label: 'Observações', type: 'textarea' },
    ],
    columns: [
      { label: 'Auditoria', render: (item) => primaryCell(item.auditor, `ID ${item.id} | ${formatDate(item.data_auditoria) ?? 'Sem data'}`) },
      { label: 'Inventário', render: (item, context) => context.getLookupLabel('inventarios', item.inventario_id) },
      { label: 'Observações', render: (item) => String(item.observacoes ?? 'Sem observações') },
      { label: 'Empresa', render: (item) => String(item.empresa_id ?? '-') },
    ],
  },
};

export function getCrudModuleConfig(slug: string) {
  return moduleCrudConfig[slug] ?? null;
}

