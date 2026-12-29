export type SituacaoTermo = 'EMITIDO' | 'ASSINADO' | 'ENCERRADO' | 'CANCELADO';

export type LugarDoBem = { empresa: string | null; cnpj: string | null; filial: string | null; setor: string | null; local: string | null; responsavel: string | null };

export type TransferenciaNoTermo = { id: number; data: string; motivo: string; de: LugarDoBem; para: LugarDoBem };

export type ItemTermo = {
  id: number;
  bem_patrimonial_id: number;
  tombo: string | null;
  nome: string;
  tipo: string | null;
  marca: string | null;
  modelo: string | null;
  serie: string | null;
  setor?: string | null;
  local: string | null;
  estado: string | null;
  /** De onde o bem veio, quando chegou à pessoa por transferência. Termos antigos não têm. */
  transferencia?: TransferenciaNoTermo | null;
  acessorios: string | null;
  liberado_em: string | null;
  liberado_motivo: 'DEVOLUCAO' | 'TRANSFERENCIA' | 'BAIXA' | 'CANCELAMENTO' | null;
  estado_devolucao: string | null;
  recebido_por: string | null;
};

export type Termo = {
  id: number;
  numero: string;
  status: SituacaoTermo;
  data_entrega: string;
  responsavel: string;
  assinado_em: string | null;
  pelo_celular: boolean;
  motivo_cancelamento: string | null;
  itens: ItemTermo[];
  arquivos: Array<{ id: number; nome: string; enviado_em: string | null }>;
};

export type TermoCompleto = Termo & {
  empresa: { nome: string; fantasia: string | null; cnpj: string | null };
  pessoa: { nome: string; cpf: string | null; cargo: string | null; departamento: string | null; filial: string | null; telefone: string | null };
  uso_exclusivo: boolean;
  uso_descricao: string | null;
  observacoes: string | null;
  texto: string;
  emitido_por: string | null;
  assinatura: { em: string; ip: string | null; codigo: string; declaracao: string; imagem: string; integro: boolean } | null;
};

export type BemParaMovimentar = {
  id: number;
  tombo: string | null;
  nome: string;
  detalhe: string;
  serie: string | null;
  setor: string | null;
  local: string | null;
  local_id: number | null;
  responsavel: string | null;
  responsavel_id: number | null;
  foto: string | null;
  termo: { id: number; numero: string; status: SituacaoTermo; responsavel: string } | null;
};

export type PessoaParaMovimentar = { id: number; nome: string; cargo: string | null; departamento: string | null; tem_cpf: boolean };

export type OpcoesTermo = {
  bens: BemParaMovimentar[];
  responsaveis: PessoaParaMovimentar[];
};

/** Abre o Novo termo já com os bens e a pessoa. */
export const enderecoNovoTermo = (bens: number[], responsavelId?: number | null) =>
  `/dashboard/modulos/termos-entrega?bens=${bens.join(',')}${responsavelId ? `&pessoa=${responsavelId}` : ''}`;

export const SITUACAO_TERMO: Record<SituacaoTermo, string> = {
  EMITIDO: 'Falta assinar',
  ASSINADO: 'Assinado',
  ENCERRADO: 'Encerrado',
  CANCELADO: 'Cancelado',
};

export const SAIDA_DO_TERMO: Record<NonNullable<ItemTermo['liberado_motivo']>, string> = {
  DEVOLUCAO: 'Devolvido',
  TRANSFERENCIA: 'Transferido',
  BAIXA: 'Baixado',
  CANCELAMENTO: 'Cancelado',
};

export const dataBr = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');

/** Data e hora no horário de Brasília, igual no papel e em qualquer aparelho. */
export const dataHoraBr = (iso: string) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }).replace(',', ' às');

/** Hoje no fuso da pessoa (toISOString vira amanhã depois das 21h). */
export function hoje(): string {
  const agora = new Date();
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
}
