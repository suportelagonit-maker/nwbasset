"use client";
import { BotaoPermitido, usePode } from "@/components/Permissoes";
import type { ChangeEvent, ReactNode } from "react";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { buscarTudo } from "@/lib/buscar-tudo";
import { handleUnauthorizedClientResponse } from "@/lib/client-auth";
import Link from "next/link";
import { CopyIcon } from "@nwb/icons/react";
import CampoValor from "@/components/CampoValor";
import { moedaEstrangeira } from "@/lib/moeda";
import FichaBem from "@/components/FichaBem";
import DuplicarBem from "@/components/DuplicarBem";
import BuscarPessoaNwb, { PessoasDoNwbSystem, type ResponsavelEscolhido } from "@/components/BuscarPessoaNwb";
import { useEmpresaAtiva } from "@/components/SeletorEmpresa";
import { reduzirFoto } from "@/lib/reduzir-foto";
import LeitorCodigo from "@/components/LeitorCodigo";
import { PERMISSAO_DO_ITEM } from "@/lib/admin-navigation";
import { getCrudModuleConfig } from "@/lib/module-crud-config";
import PatrimonioEtiquetaCard from "./PatrimonioEtiquetaCard";
import SystemConfirmDialog from "./SystemConfirmDialog";
import SystemFeedbackStack from "./SystemFeedbackStack";
import { useEscapeToClose } from "@/hooks/use-escape-to-close";
import { AvisoRascunho, RascunhosPendentes } from "@/components/Rascunhos";
import { useRascunho } from "@/hooks/use-rascunho";
import { enviar } from "@/lib/enviar";
import { apagarRascunho, aproveitarRascunhoAntigo, guardarArquivos, lerArquivos, prefixoDoEscopo } from "@/lib/rascunhos";
export type ModuleLookupConfig = {
  key: string;
  path: string;
  label: (item: Record<string, unknown>) => string;
};
export type ModuleFieldConfig = {
  name: string;
  label: string;
  type:
    | "text"
    | "email"
    | "date"
    | "number"
    | "money"
    | "textarea"
    | "select"
    | "checkbox-group";
  required?: boolean;
  hidden?: boolean;
  readOnly?: boolean;
  placeholder?: string;
  /** Explicacao curta abaixo do campo, para o que nao e obvio no rotulo. */
  helpText?: string;
  rows?: number;
  valueType?: "string" | "number";
  defaultValue?: string | ((context: { empresaId: number | null }) => string);
  options?: Array<{ value: string; label: string }>;
  lookupKey?: string;
  lookupValueKey?: string;
  filterOption?: (
    item: Record<string, unknown>,
    form: Record<string, string>,
    lookups: Record<string, Record<string, unknown>[]>,
  ) => boolean;
  visibleWhen?: (
    form: Record<string, string>,
    lookups: Record<string, Record<string, unknown>[]>,
  ) => boolean;
  clearOnChange?: string[];
  /** Só em "money": símbolo da moeda e casas depois da vírgula. */
  simbolo?: (form: Record<string, string>) => string;
  casas?: number;
  disabled?: (form: Record<string, string>) => boolean;
};
export type ModuleColumnConfig = {
  label: string;
  render: (
    item: Record<string, unknown>,
    context: {
      lookups: Record<string, Record<string, unknown>[]>;
      getLookupLabel: (lookupKey: string, id: unknown) => string;
      /** Recarrega a lista depois de uma ação feita dentro da célula. */
      recarregar: () => void;
      /** Abre o registro para consulta. */
      abrir: (record: Record<string, unknown>) => void;
    },
  ) => ReactNode;
};
export type ModuleStepConfig = {
  key: string;
  label: string;
  description?: string;
  fields: string[];
  compactSummary?: boolean;
  formGridClassName?: string;
};
export type ModuleConfig = {
  key: string;
  label: string;
  summary: string;
  endpoint: string;
  createLabel: string;
  allowCreate?: boolean;
  emptyMessage: string;
  modalMaxWidthClassName?: string;
  steppedBodyMinHeightClassName?: string;
  lookups?: ModuleLookupConfig[];
  fields: ModuleFieldConfig[];
  columns: ModuleColumnConfig[];
  steps?: ModuleStepConfig[];
};
type GenericModuleManagementProps = {
  empresaId: number | null;
  slug: string;
  empresaNome?: string | null;
  empresaLogoUrl?: string | null;
  headerVariant?: "full" | "compact";
};
type ModalMode = "create" | "edit" | "view" | null;
type ConfirmDialogState = {
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: "danger" | "primary";
  action: () => Promise<void> | void;
};
type AssetPreviewState = {
  type: "image" | "document";
  url: string;
  name: string;
  mimeType?: string;
};
type PendingImageUpload = {
  id: string;
  file: File;
  name: string;
  previewUrl: string;
};
type PendingDocumentUpload = {
  id: string;
  file: File;
  name: string;
  tipoDocumento: string;
  previewUrl: string;
  mimeType: string;
};
const documentTypeOptions = [
  { value: "NF_E", label: "NF-e" },
  { value: "DANFE", label: "DANFE" },
  { value: "XML", label: "XML" },
  { value: "ORCAMENTO", label: "Orçamento" },
  { value: "GARANTIA", label: "Garantia" },
  { value: "TERMO_DOACAO", label: "Termo de doação" },
] as const;
function EyeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-4 w-4"
    >
      
      <path d="M1.5 12s3.9-6.5 10.5-6.5S22.5 12 22.5 12 18.6 18.5 12 18.5 1.5 12 1.5 12Z" />
      <circle cx="12" cy="12" r="3.3" />
    </svg>
  );
}
function PencilIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-4 w-4"
    >
      
      <path d="m4 20 4.1-1 9.8-9.8a2.1 2.1 0 0 0-3-3L5.1 16 4 20Z" />
      <path d="m13.5 6.5 4 4" />
    </svg>
  );
}
function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-4 w-4"
    >
      
      <path d="M4 7h16" />
      <path d="M9 7V4.8c0-.4.4-.8.8-.8h4.4c.4 0 .8.4.8.8V7" />
      <path d="M6.2 7 7 19.2c0 .5.4.8.8.8h8.4c.4 0 .8-.3.8-.8L17.8 7" />
      <path d="M10 11.2v4.6" /> <path d="M14 11.2v4.6" />
    </svg>
  );
}
function StarIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      className="h-4 w-4"
    >
      
      <path d="m12 3.8 2.5 5.1 5.7.8-4.1 4 1 5.7L12 16.8l-5.1 2.6 1-5.7-4.1-4 5.7-.8L12 3.8Z" />
    </svg>
  );
}
function normalizeFieldValue(field: ModuleFieldConfig, rawValue: unknown) {
  if (rawValue === null || rawValue === undefined) {
    return "";
  }
  // O campo de data do navegador so aceita AAAA-MM-DD; com o horario da API
  // (2026-12-01T03:00:00.000000Z) ele aparecia vazio na edicao.
  if (field.type === "date") {
    return String(rawValue).slice(0, 10);
  }
  return String(rawValue);
}
function getDefaultValue(field: ModuleFieldConfig, empresaId: number | null) {
  if (typeof field.defaultValue === "function") {
    return field.defaultValue({ empresaId });
  }
  if (field.defaultValue !== undefined) {
    return field.defaultValue;
  }
  return "";
}
/**
 * Numeros que um codigo lido pode representar: o proprio conteudo, so os
 * digitos e os seis ultimos digitos (o numero visivel da plaqueta costuma ser
 * o final do codigo impresso).
 */
function candidatosDaEtiqueta(codigo: string) {
  const bruto = codigo.trim();
  const digitos = bruto.replace(/\D/g, "");
  const lista = [bruto, digitos, digitos.length > 6 ? digitos.slice(-6) : ""];
  return Array.from(new Set(lista.filter((item) => item.length > 0)));
}

/** Opcao do select que corresponde a etiqueta lida, quando existe. */
function opcaoDaEtiqueta(
  opcoes: { value: string; label: string }[],
  codigo: string,
) {
  const candidatos = candidatosDaEtiqueta(codigo);
  const normalizar = (valor: string) => valor.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const semZeros = (valor: string) => valor.replace(/^0+/, "") || valor;

  for (const candidato of candidatos) {
    const alvo = normalizar(candidato);
    if (alvo.length < 3) {
      continue;
    }
    const encontrada = opcoes.find((opcao) => {
      const valor = normalizar(opcao.value);
      /* O rotulo dos bens e "numero do tombo - descricao". */
      const identificador = normalizar(opcao.label.split(" - ")[0] ?? "");
      return (
        valor === alvo ||
        identificador === alvo ||
        semZeros(valor) === semZeros(alvo) ||
        semZeros(identificador) === semZeros(alvo)
      );
    });
    if (encontrada) {
      return encontrada;
    }
  }

  return null;
}

const REGISTROS_POR_PAGINA = 50;

/** Sem acento e em minúsculas: "Informática" é achada por "informatica". */
function normalizarBusca(valor: string) {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function onlyDigits(value: string) {
  return value.replace(/\D/g, "");
}
function maskCpf(value: string) {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 3) {
    return digits;
  }
  if (digits.length <= 6) {
    return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  }
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}
function maskTelefone(value: string) {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 2) {
    return digits ? `(${digits}` : "";
  }
  if (digits.length <= 6) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  }
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}
function maskResponsavelField(fieldName: string, value: string) {
  if (fieldName === "cpf") {
    return maskCpf(value);
  }
  if (fieldName === "telefone") {
    return maskTelefone(value);
  }
  return value;
}
function isValidCpf(value: string) {
  const digits = onlyDigits(value);
  if (digits.length !== 11) {
    return false;
  }
  if (/^(\d)\1{10}$/.test(digits)) {
    return false;
  }
  const calculateCheckDigit = (base: string, factor: number) => {
    let total = 0;
    for (const char of base) {
      total += Number(char) * factor;
      factor -= 1;
    }
    const remainder = total % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };
  const firstCheckDigit = calculateCheckDigit(digits.slice(0, 9), 10);
  const secondCheckDigit = calculateCheckDigit(
    `${digits.slice(0, 9)}${firstCheckDigit}`,
    11,
  );
  return (
    firstCheckDigit === Number(digits[9]) &&
    secondCheckDigit === Number(digits[10])
  );
}
function getResponsavelFieldError(fieldName: string, value: string) {
  if (fieldName === "cpf") {
    const digits = onlyDigits(value);
    if (!digits.length) {
      return null;
    }
    if (digits.length < 11) {
      return "CPF incompleto.";
    }
    if (!isValidCpf(value)) {
      return "CPF inválido.";
    }
    return null;
  }
  if (fieldName === "telefone") {
    const digits = onlyDigits(value);
    if (!digits.length) {
      return null;
    }
    if (digits.length < 10) {
      return "Telefone incompleto.";
    }
    if (digits.length > 11) {
      return "Telefone inválido.";
    }
    return null;
  }
  return null;
}
function getRecordImages(record: Record<string, unknown> | null) {
  if (!record || !Array.isArray(record.imagens)) {
    return [];
  }
  return record.imagens.filter(
    (imagem): imagem is Record<string, unknown> =>
      typeof imagem === "object" && imagem !== null,
  );
}
function getRecordDocuments(record: Record<string, unknown> | null) {
  if (!record || !Array.isArray(record.documentos)) {
    return [];
  }
  return record.documentos.filter(
    (documento): documento is Record<string, unknown> =>
      typeof documento === "object" && documento !== null,
  );
}
function formatFileSize(sizeInBytes: unknown) {
  const numericSize = Number(sizeInBytes ?? 0);
  if (!Number.isFinite(numericSize) || numericSize <= 0) {
    return "0 KB";
  }
  if (numericSize >= 1024 * 1024) {
    return `${(numericSize / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(numericSize / 1024))} KB`;
}
function getDocumentPreviewUrl(url: string) {
  return `${url}#toolbar=0&navpanes=0&scrollbar=0&zoom=100`;
}
function getDocumentTypeLabel(tipoDocumento: unknown) {
  return (
    documentTypeOptions.find(
      (option) => option.value === String(tipoDocumento ?? ""),
    )?.label ?? String(tipoDocumento ?? "Documento")
  );
}
function createPendingUploadId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeSelectText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function parseDecimalValue(value: string) {
  let normalized = String(value ?? "")
    .replace(/\s+/g, "")
    .trim();
  if (!normalized) {
    return null;
  }

  if (normalized.includes(",") && normalized.includes(".")) {
    const commaIndex = normalized.lastIndexOf(",");
    const dotIndex = normalized.lastIndexOf(".");
    if (commaIndex > dotIndex) {
      normalized = normalized.replace(/\./g, "").replace(",", ".");
    } else {
      normalized = normalized.replace(/,/g, "");
    }
  } else if (normalized.includes(",")) {
    normalized = normalized.replace(/\./g, "").replace(",", ".");
  }

  if (!normalized) {
    return null;
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function toDateOnlyString(value: unknown) {
  const asText = String(value ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(asText) ? asText : null;
}

function isRegraVigenteHoje(regra: Record<string, unknown>, hoje: string) {
  const inicio = toDateOnlyString(regra.data_inicio_vigencia);
  const fim = toDateOnlyString(regra.data_fim_vigencia);
  if (inicio && inicio > hoje) {
    return false;
  }
  if (fim && fim < hoje) {
    return false;
  }
  return true;
}

function resolveRegraDepreciacaoPorCategoria(
  categoria: string,
  lookups: Record<string, Record<string, unknown>[]>,
) {
  const categoriaNormalizada = normalizeSelectText(categoria);
  if (!categoriaNormalizada) {
    return null;
  }

  const regras = lookups.regras_depreciacao ?? [];
  if (!regras.length) {
    return null;
  }

  const hoje = new Date().toISOString().slice(0, 10);
  const tipos = lookups.tipos_bens ?? [];
  const tipoCorrespondente = tipos.find(
    (tipo) => normalizeSelectText(String(tipo.nome ?? "")) === categoriaNormalizada,
  );
  const tipoId = tipoCorrespondente?.id ? String(tipoCorrespondente.id) : null;

  const candidatas = regras.filter((regra) => {
    const ativo = regra.ativo;
    if (ativo !== undefined && ativo !== null && ativo !== true && ativo !== 1 && ativo !== "1") {
      return false;
    }
    if (!isRegraVigenteHoje(regra, hoje)) {
      return false;
    }
    const regraTipoId = regra.tipo_bem_id !== undefined && regra.tipo_bem_id !== null ? String(regra.tipo_bem_id) : null;
    const regraTipoNome = normalizeSelectText(
      String(
        regra.tipo_bem ??
          ((regra.tipo_bem_objeto as Record<string, unknown> | undefined)?.nome ?? ""),
      ),
    );
    if (tipoId && regraTipoId && regraTipoId === tipoId) {
      return true;
    }
    return regraTipoNome === categoriaNormalizada;
  });

  if (!candidatas.length) {
    return null;
  }

  const ordenadas = [...candidatas].sort((a, b) => {
    const dataA = String(a.data_inicio_vigencia ?? a.updated_at ?? a.created_at ?? "");
    const dataB = String(b.data_inicio_vigencia ?? b.updated_at ?? b.created_at ?? "");
    if (dataA === dataB) {
      return Number(b.id ?? 0) - Number(a.id ?? 0);
    }
    return dataB.localeCompare(dataA);
  });

  return ordenadas[0] ?? null;
}

/** Bem em outra moeda: o valor em reais sai do valor e da cotação. */
function converterMoeda(antes: Record<string, string>, depois: Record<string, string>) {
  if (!moedaEstrangeira(depois.moeda)) {
    // Voltou para real: o número já digitado continua valendo.
    const valor = moedaEstrangeira(antes.moeda) ? depois.valor_moeda : depois.valor_aquisicao;
    return { ...depois, moeda: "BRL", valor_moeda: "", cotacao: "", valor_aquisicao: valor ?? "" };
  }
  const valorMoeda = moedaEstrangeira(antes.moeda) ? depois.valor_moeda : depois.valor_aquisicao;
  const pronto = Boolean(valorMoeda) && Boolean(depois.cotacao);
  return {
    ...depois,
    valor_moeda: valorMoeda ?? "",
    valor_aquisicao: pronto ? (Number(valorMoeda) * Number(depois.cotacao)).toFixed(2) : "",
  };
}

function calcularCamposAutomaticosDepreciacao(
  form: Record<string, string>,
  lookups: Record<string, Record<string, unknown>[]>,
) {
  const categoria = String(form.categoria ?? "");
  if (!categoria) {
    return { vidaUtil: "", valorResidual: "" };
  }

  const regra = resolveRegraDepreciacaoPorCategoria(categoria, lookups);
  if (!regra) {
    return { vidaUtil: "", valorResidual: "" };
  }

  const vidaUtilRegra = Number(regra.vida_util_anos ?? 0);
  const vidaUtil = Number.isFinite(vidaUtilRegra) && vidaUtilRegra > 0 ? String(vidaUtilRegra) : "";

  const percentualResidual = Number(regra.valor_residual_percentual ?? 0);
  const aquisicao = parseDecimalValue(String(form.valor_aquisicao ?? ""));
  if (aquisicao === null || !Number.isFinite(percentualResidual) || percentualResidual < 0) {
    return { vidaUtil, valorResidual: "" };
  }

  const residual = Math.max(
    0,
    Math.round((aquisicao * (percentualResidual / 100)) * 100) / 100,
  );
  return { vidaUtil, valorResidual: residual.toFixed(2) };
}

// Lista vazia sem explicacao parece defeito: diz o que falta cadastrar e onde.
const LISTAS_DA_ESTRUTURA: Record<string, { aviso: string; acao?: string; href?: string }> = {
  unidades: {
    aviso: "Esta filial ainda não tem unidade administrativa cadastrada.",
    acao: "Cadastrar unidade",
    href: "/dashboard/modulos/unidades-administrativas",
  },
  departamentos: {
    aviso: "Esta unidade ainda não tem departamento cadastrado.",
    acao: "Cadastrar departamento",
    href: "/dashboard/modulos/departamentos",
  },
  locais: {
    aviso: "Este departamento ainda não tem local cadastrado.",
    acao: "Cadastrar local",
    href: "/dashboard/modulos/locais",
  },
  responsaveis: {
    aviso: "Este departamento ainda não tem responsável.",
  },
};

function parseCheckboxGroupValues(rawValue: string, options: Array<{ value: string; label: string }>) {
  if (!rawValue) {
    return new Set<string>();
  }
  const selected = new Set<string>();
  const normalizedRaw = normalizeSelectText(rawValue);
  const tokens = rawValue
    .split(/[,;/|]+/g)
    .map((token) => token.trim())
    .filter(Boolean);

  for (const token of tokens) {
    const normalizedToken = normalizeSelectText(token);
    const directOption = options.find(
      (option) =>
        normalizeSelectText(option.value) === normalizedToken ||
        normalizeSelectText(option.label) === normalizedToken,
    );
    if (directOption) {
      selected.add(directOption.value);
      continue;
    }
    if (normalizedToken.includes("110")) {
      selected.add("110V");
    }
    if (normalizedToken.includes("220")) {
      selected.add("220V");
    }
    if (normalizedToken.includes("bi")) {
      selected.add("BI_VOLTS");
    }
  }

  if (normalizedRaw.includes("110") && normalizedRaw.includes("220")) {
    selected.add("110V");
    selected.add("220V");
  }
  if (normalizedRaw.includes("bi")) {
    selected.add("BI_VOLTS");
  }

  return selected;
}

function serializeCheckboxGroupValues(
  selectedValues: Set<string>,
  options: Array<{ value: string; label: string }>,
) {
  if (selectedValues.size === 0) {
    return "";
  }
  const orderedLabels = options
    .filter((option) => selectedValues.has(option.value))
    .map((option) => option.label);
  return orderedLabels.join(", ");
}
function getPlaquetaPreviewItems(
  records: Record<string, unknown>[],
  empresaId: number | null,
  empresaNome?: string | null,
  empresaLogoUrl?: string | null,
) {
  if (records.length > 0) {
    return records.slice(0, 6).map((record, index) => {
      const empresa =
        typeof record.empresa === "object" && record.empresa !== null
          ? (record.empresa as Record<string, unknown>)
          : null;
      return {
        id: String(record.id ?? index),
        numeroPlaqueta: String(
          record.numero_plaqueta ?? record.codigo_plaqueta ?? `08${33 + index}`,
        ),
        barcodeValue: String(
          record.link_consulta ??
            record.codigo_barras_conteudo ??
            record.codigo_plaqueta ??
            `PAT-${empresaId ?? 1}-08${33 + index}`,
        ),
        empresaNome: String(
          record.empresa_nome ?? empresa?.nome_fantasia ?? "Empresa",
        ),
        logoSrc: String(record.empresa_logo_url ?? empresa?.logo_url ?? ""),
      };
    });
  }
  return ["0837", "0838", "0835", "0836", "0833", "0834"].map((numero) => ({
    id: numero,
    numeroPlaqueta: numero,
    barcodeValue: `PAT-${empresaId ?? 1}-${numero}`,
    empresaNome: empresaNome ?? "Sua empresa",
    logoSrc: empresaLogoUrl ?? null,
  }));
}

const ASSET_DETAILS_MARKER = "--- ESPECIFICACOES TECNICAS ---";
const ASSET_DETAILS_FIELDS: Array<{ field: string; label: string }> = [
  { field: "subtipo_equipamento", label: "Produto de equipamento" },
  { field: "subtipo_informatica", label: "Produto de informatica" },
  { field: "subtipo_mobiliario", label: "Produto de mobiliario" },
  { field: "subtipo_utensilio", label: "Produto de utensilio" },
  { field: "subtipo_veiculo", label: "Tipo de veiculo" },
  { field: "subtipo_generico", label: "Produto" },
  { field: "processador", label: "Processador" },
  { field: "memoria_ram", label: "Memoria RAM" },
  { field: "armazenamento", label: "Armazenamento" },
  { field: "sistema_operacional", label: "Sistema operacional" },
  { field: "tamanho_tela", label: "Tamanho da tela" },
  { field: "placa_veiculo", label: "Placa do veiculo" },
  { field: "ano_fabricacao", label: "Ano de fabricação" },
  { field: "combustivel", label: "Combustivel" },
  { field: "material", label: "Material" },
  { field: "dimensoes", label: "Dimensoes" },
  { field: "capacidade", label: "Capacidade" },
  { field: "potencia", label: "Potencia" },
  { field: "ergonomica", label: "Ergonomica" },
  { field: "voltagem", label: "Voltagem" },
];

function stripAssetDetailsFromDescription(descricao: string) {
  const markerIndex = descricao.indexOf(ASSET_DETAILS_MARKER);
  if (markerIndex === -1) {
    return descricao.trim();
  }
  return descricao.slice(0, markerIndex).trim();
}

function buildAssetDetailsLines(form: Record<string, string>) {
  return ASSET_DETAILS_FIELDS.map(({ field, label }) => {
    const value = String(form[field] ?? "").trim();
    return value ? `${label}: ${value}` : null;
  }).filter((line): line is string => Boolean(line));
}

function mergeAssetDescriptionWithDetails(descricao: string, form: Record<string, string>) {
  const baseDescription = stripAssetDetailsFromDescription(descricao);
  const detailsLines = buildAssetDetailsLines(form);
  if (!detailsLines.length) {
    return baseDescription;
  }
  return `${baseDescription}\n\n${ASSET_DETAILS_MARKER}\n${detailsLines.join("\n")}`;
}

function hydrateAssetDetailsFromDescription(
  descricao: string,
  currentForm: Record<string, string>,
) {
  const markerIndex = descricao.indexOf(ASSET_DETAILS_MARKER);
  if (markerIndex === -1) {
    return currentForm;
  }
  const detailsChunk = descricao.slice(markerIndex + ASSET_DETAILS_MARKER.length).trim();
  if (!detailsChunk) {
    return currentForm;
  }
  const labelToField = new Map(ASSET_DETAILS_FIELDS.map((item) => [item.label, item.field]));
  const nextForm = { ...currentForm };
  for (const rawLine of detailsChunk.split(/\r?\n/)) {
    const [rawLabel, ...rawValueParts] = rawLine.split(":");
    if (!rawLabel || rawValueParts.length === 0) {
      continue;
    }
    const field = labelToField.get(rawLabel.trim());
    if (!field) {
      continue;
    }
    nextForm[field] = rawValueParts.join(":").trim();
  }
  return nextForm;
}
/** Quem chega com um item novo costuma abrir um inventário em vez de cadastrar o bem. */
function AvisoBemOuInventario() {
  const pode = usePode();
  return (
    <div className="mt-3 flex max-w-3xl flex-wrap items-center gap-x-4 gap-y-2 rounded-[16px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] px-4 py-3 text-sm leading-6 text-[var(--ink)]">
      <p className="min-w-[220px] flex-1">
        <b>Chegou um item novo?</b> Cadastre em Bens. O inventário serve para conferir o que já está cadastrado.
      </p>
      {pode("bens.criar") ? (
        <Link href="/dashboard/modulos/bens" prefetch={false} className="admin-btn-secondary shrink-0">
          Ir para Bens
        </Link>
      ) : null}
    </div>
  );
}

/** O que a pessoa faz em cada tela, em uma frase. */
const DESCRICAO_DA_TELA: Record<string, string> = {
  bens: "Todos os bens da empresa ativa. Clique no olho para ver a ficha e no lápis para corrigir.",
  "tipos-bens": "Os grandes grupos de bens. Cada um tem a sua regra de depreciação.",
  "tipos-produtos": "Os nomes usados no cadastro dos bens, como Notebook ou Cadeira.",
  inventarios: "Confira se os bens cadastrados continuam no lugar, lendo as etiquetas com o celular.",
  divergencias: "O que a contagem encontrou de diferente do cadastro, e o que foi feito.",
  conciliacoes: "O resultado de cada inventário: quantos bens eram esperados e quantos foram encontrados.",
  auditorias: "Registro de quem conferiu cada inventário.",
  "transferencias-bens": "Mudanças de sala, departamento ou responsável.",
  "baixas-bens": "Bens que saíram do patrimônio, com a data e o motivo.",
  "historico-localizacao-bens": "Por onde cada bem passou. As transferências entram aqui sozinhas.",
};

export default function GenericModuleManagement({
  empresaId,
  slug,
  empresaNome,
  empresaLogoUrl,
  headerVariant = "full",
}: GenericModuleManagementProps) {
  const config = getCrudModuleConfig(slug);
  /* Leitura da etiqueta pela camera, nos selects que identificam bem ou plaqueta. */
  const podeCadastrarPessoa = usePode()("bens.criar");
  const [buscaPessoa, setBuscaPessoa] = useState<{
    campo: ModuleFieldConfig;
    filialId: string;
    departamentoId: string;
  } | null>(null);
  const [leitor, setLeitor] = useState<{
    campo: ModuleFieldConfig;
    opcoes: { value: string; label: string }[];
  } | null>(null);
  const [records, setRecords] = useState<Record<string, unknown>[]>([]);
  const [busca, setBusca] = useState("");
  const [paginaAtual, setPaginaAtual] = useState(1);
  const lookupsComFalha = useRef(new Set<string>());
  const [lookups, setLookups] = useState<
    Record<string, Record<string, unknown>[]>
  >({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [messageTitle, setMessageTitle] = useState<string | null>(null);
  const [errorTitle, setErrorTitle] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [selectedRecord, setSelectedRecord] = useState<Record<
    string,
    unknown
  > | null>(null);
  const { nome: nomeEmpresaAtiva, empresaId: empresaAtivaId, usuario } = useEmpresaAtiva();
  const [ficha, setFicha] = useState<Record<string, unknown> | null>(null);
  const [bemDuplicado, setBemDuplicado] = useState<Record<string, unknown> | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [dataFimIndeterminada, setDataFimIndeterminada] = useState(false);
  const [tipoBemFiltro, setTipoBemFiltro] = useState<string>("");
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadingDocuments, setUploadingDocuments] = useState(false);
  const [uploadDocumentType, setUploadDocumentType] = useState("DANFE");
  const [documentTypeMenuOpen, setDocumentTypeMenuOpen] = useState(false);
  const [pendingImages, setPendingImages] = useState<PendingImageUpload[]>([]);
  const [pendingDocuments, setPendingDocuments] = useState<
    PendingDocumentUpload[]
  >([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(
    null,
  );
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [assetPreview, setAssetPreview] = useState<AssetPreviewState | null>(
    null,
  );
  const moduloPermissao = PERMISSAO_DO_ITEM[config.key] ?? "bens";
  const isReadOnly = modalMode === "view";
  const isPlaquetasModule = config.key === "plaquetas";
  const plaquetaPreviewItems = useMemo(
    () =>
      getPlaquetaPreviewItems(records, empresaId, empresaNome, empresaLogoUrl),
    [empresaId, empresaLogoUrl, empresaNome, records],
  );
  useEffect(() => {
    if (!modalMode) {
      return;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [modalMode]);
  useEffect(() => {
    if (!config) {
      return;
    }
    void refreshAll();
  }, [slug]);
  if (!config) {
    return null;
  }
  const modalSteps = useMemo(() => config.steps ?? [], [config.steps]);
  const hasSteps = modalSteps.length > 0;
  const currentStep = hasSteps
    ? (modalSteps[activeStepIndex] ?? modalSteps[0])
    : null;
  const useInlineSummary = currentStep?.compactSummary ?? false;
  const stepFormGridClassName =
    currentStep?.formGridClassName ?? "md:grid-cols-2";
  const steppedBodyMinHeightClassName =
    config.steppedBodyMinHeightClassName ?? "min-h-[420px] lg:min-h-[448px]";
  const isAssetModule = config.key === "bens";
  const isTipoProdutoModule = config.key === "tipos-produtos";
  const isCompactHeader = headerVariant === "compact";
  const isAssetAttachmentsStep = isAssetModule && currentStep?.key === "anexos";
  const isResponsaveisModule = config.key === "responsaveis";
  const isResponsabilidadeBensModule = config.key === "responsabilidade-bens";
  const isTransferenciasBensModule = config.key === "transferencias-bens";
  const selectedImages = getRecordImages(selectedRecord);
  const selectedDocuments = getRecordDocuments(selectedRecord);
  const visibleImages = selectedImages.slice(0, 5);
  const totalImageCount = selectedImages.length + pendingImages.length;
  const imageInputId = `asset-images-${selectedRecord?.id ?? "novo"}`;
  const documentInputId = `asset-documents-${selectedRecord?.id ?? "novo"}`;
  const tipoBemFiltroOptions = useMemo(() => {
    if (!isTipoProdutoModule) return [];
    const map = new Map<string, { value: string; label: string }>();
    const push = (value: string, label: string) => {
      const normalized = normalizeSelectText(label || value);
      if (!normalized) return;
      if (map.has(normalized)) return;
      map.set(normalized, { value, label });
    };
    (lookups.tipos_bens ?? []).forEach((tipo) => {
      const value = String(tipo.id ?? "");
      const label =
        getLookupLabel("tipos_bens", tipo.id) ||
        String(tipo.nome ?? tipo.tipo_bem ?? "");
      push(value || label, label);
    });
    records.forEach((record) => {
      const raw =
        String(record.tipo_bem ?? record.tipo ?? record.tipo_nome ?? "") || "";
      if (raw) {
        push(raw, raw);
      }
    });
    const options = Array.from(map.values());
    return options.sort((a, b) =>
      a.label.localeCompare(b.label, "pt-BR", { sensitivity: "base" }),
    );
  }, [getLookupLabel, isTipoProdutoModule, lookups.tipos_bens, records]);
  const recordsDoTipo = useMemo(() => {
    if (!isTipoProdutoModule || !tipoBemFiltro) return records;
    const alvo = normalizeSelectText(tipoBemFiltro);
    return records.filter((record) => {
      const label =
        getLookupLabel("tipos_bens", record.tipo_bem_id) ||
        String(record.tipo_bem ?? record.tipo ?? record.tipo_nome ?? "");
      const matchLabel = normalizeSelectText(label);
      const matchId = normalizeSelectText(String(record.tipo_bem_id ?? ""));
      return matchLabel === alvo || matchId === alvo;
    });
  }, [getLookupLabel, isTipoProdutoModule, records, tipoBemFiltro]);
  // Busca em tudo o que identifica o registro: os próprios valores e o nome
  // do que ele referencia (local, responsável, bem, filial...).
  const textoDeBusca = useMemo(() => {
    const rotulos = new Map<string, Map<string, string>>();
    config.lookups?.forEach((lookup) => {
      rotulos.set(
        lookup.key,
        new Map(
          (lookups[lookup.key] ?? []).map((item) => [
            String(item.id ?? ""),
            lookup.label(item),
          ]),
        ),
      );
    });
    return new Map(
      recordsDoTipo.map((record) => {
        const partes = Object.values(record).filter(
          (valor) => typeof valor === "string" || typeof valor === "number",
        );
        config.fields.forEach((field) => {
          if (field.lookupKey) {
            partes.push(
              rotulos.get(field.lookupKey)?.get(String(record[field.name] ?? "")) ?? "",
            );
          }
        });
        return [record, normalizarBusca(partes.join(" "))] as const;
      }),
    );
  }, [config, lookups, recordsDoTipo]);
  const filteredRecords = useMemo(() => {
    const termos = normalizarBusca(busca).split(" ").filter(Boolean);
    if (termos.length === 0) {
      return recordsDoTipo;
    }
    return recordsDoTipo.filter((record) =>
      termos.every((termo) => textoDeBusca.get(record)?.includes(termo)),
    );
  }, [busca, recordsDoTipo, textoDeBusca]);
  const totalPaginas = Math.max(1, Math.ceil(filteredRecords.length / REGISTROS_POR_PAGINA));
  const paginaVisivel = Math.min(paginaAtual, totalPaginas);
  const registrosDaPagina = filteredRecords.slice(
    (paginaVisivel - 1) * REGISTROS_POR_PAGINA,
    paginaVisivel * REGISTROS_POR_PAGINA,
  );
  const visibleFields = useMemo(() => {
    const baseFields = config.fields.filter(
      (field) =>
        !field.hidden &&
        (field.visibleWhen ? field.visibleWhen(form, lookups) : true),
    );
    if (!currentStep) {
      return baseFields;
    }
    const currentFieldNames = new Set(currentStep.fields);
    const stepFieldOrder = new Map(
      currentStep.fields.map((fieldName, index) => [fieldName, index]),
    );
    return baseFields
      .filter((field) => currentFieldNames.has(field.name))
      .sort(
        (a, b) =>
          (stepFieldOrder.get(a.name) ?? Number.MAX_SAFE_INTEGER) -
          (stepFieldOrder.get(b.name) ?? Number.MAX_SAFE_INTEGER),
      );
  }, [config.fields, currentStep, form, lookups]);
  const transferenciaBemSelecionado = useMemo(() => {
    if (!isTransferenciasBensModule) {
      return null;
    }
    const bemSelecionadoId = String(form.bem_patrimonial_id ?? "");
    if (!bemSelecionadoId) {
      return null;
    }
    return (
      (lookups.bens ?? []).find(
        (bem) => String(bem.id ?? "") === bemSelecionadoId,
      ) ?? null
    );
  }, [form.bem_patrimonial_id, isTransferenciasBensModule, lookups.bens]);

  useEffect(() => {
    if (!isAssetModule || !modalMode || isReadOnly) {
      return;
    }

    const { vidaUtil, valorResidual } = calcularCamposAutomaticosDepreciacao(
      form,
      lookups,
    );

    setForm((current) => {
      if (
        String(current.vida_util_anos ?? "") === vidaUtil &&
        String(current.valor_residual ?? "") === valorResidual
      ) {
        return current;
      }
      return {
        ...current,
        vida_util_anos: vidaUtil,
        valor_residual: valorResidual,
      };
    });
  }, [
    form.categoria,
    form.valor_aquisicao,
    isAssetModule,
    isReadOnly,
    lookups.regras_depreciacao,
    lookups.tipos_bens,
    modalMode,
    form,
    lookups,
  ]);

  function applyFieldMask(field: ModuleFieldConfig, value: string) {
    if (!isResponsaveisModule) {
      return value;
    }
    return maskResponsavelField(field.name, value);
  }
  function getFieldPlaceholder(field: ModuleFieldConfig) {
    if (field.placeholder) {
      return field.placeholder;
    }
    if (!isResponsaveisModule) {
      return undefined;
    }
    if (field.name === "cpf") {
      return "000.000.000-00";
    }
    if (field.name === "telefone") {
      return "(00) 00000-0000";
    }
    return undefined;
  }
  const responsavelFieldErrors = useMemo(() => {
    const errors: Record<string, string | null> = {};
    if (isResponsaveisModule) {
      errors.cpf = getResponsavelFieldError("cpf", form.cpf ?? "");
      errors.telefone = getResponsavelFieldError(
        "telefone",
        form.telefone ?? "",
      );
    }
    return errors;
  }, [form.cpf, form.telefone, isResponsaveisModule]);
  const hasResponsavelFieldErrors = useMemo(
    () => Object.values(responsavelFieldErrors).some((error) => Boolean(error)),
    [responsavelFieldErrors],
  );
  /*
   * Rascunho automatico, no cadastro novo e na edicao, com as fotos e os
   * documentos que ainda nao foram enviados.
   */
  const escopoRascunho = `modulo-${slug}`;
  const [carregandoAnexos, setCarregandoAnexos] = useState(false);
  const tituloDoRegistro = String(
    selectedRecord?.nome ?? selectedRecord?.descricao ?? `nº ${selectedRecord?.id ?? ""}`,
  );
  const rascunho = useRascunho({
    escopo: escopoRascunho,
    alvo: modalMode === "create" ? "novo" : (selectedRecord?.id as number | undefined),
    titulo:
      modalMode === "create"
        ? config.createLabel
        : `Editar ${selectedRecord?.numero_tombo ? `${selectedRecord.numero_tombo} - ` : ""}${tituloDoRegistro}`,
    ativo: modalMode === "create" || modalMode === "edit",
    dados: form,
    aplicar: setForm,
    passo: activeStepIndex,
    aplicarPasso: (passo) =>
      setActiveStepIndex(Math.min(Math.max(passo, 0), Math.max(modalSteps.length - 1, 0))),
    anexos: pendingImages.length + pendingDocuments.length,
    carregandoAnexos,
  });
  const chaveDosAnexos = useRef<string | null>(null);

  useEffect(() => {
    aproveitarRascunhoAntigo(
      `nwbasset:${slug}:draft:v1:${empresaId ?? "sem-empresa"}`,
      `${prefixoDoEscopo(usuario, empresaAtivaId, escopoRascunho)}novo`,
      config.createLabel,
    );
    // Uma vez por tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    const chave = rascunho.chave;
    chaveDosAnexos.current = null;
    if (!chave || !isAssetModule) {
      return;
    }
    let cancelado = false;
    setCarregandoAnexos(true);
    void lerArquivos(chave).then((guardados) => {
      if (cancelado) {
        return;
      }
      chaveDosAnexos.current = chave;
      if (guardados) {
        setPendingImages((atuais) => [
          ...guardados.imagens.map((item) => ({ ...item, previewUrl: URL.createObjectURL(item.file) })),
          ...atuais,
        ]);
        setPendingDocuments((atuais) => [
          ...guardados.documentos.map((item) => ({
            ...item,
            tipoDocumento: item.tipoDocumento ?? "DANFE",
            mimeType: item.file.type,
            previewUrl: URL.createObjectURL(item.file),
          })),
          ...atuais,
        ]);
      }
      setCarregandoAnexos(false);
    });
    return () => {
      cancelado = true;
      setCarregandoAnexos(false);
    };
  }, [rascunho.chave, isAssetModule]);

  useEffect(() => {
    const chave = rascunho.chave;
    if (!chave || carregandoAnexos || chaveDosAnexos.current !== chave) {
      return;
    }
    void guardarArquivos(chave, {
      imagens: pendingImages.map(({ id, file, name }) => ({ id, file, name })),
      documentos: pendingDocuments.map(({ id, file, name, tipoDocumento }) => ({ id, file, name, tipoDocumento })),
    });
  }, [rascunho.chave, carregandoAnexos, pendingImages, pendingDocuments]);

  function descartarAnexosPendentes() {
    pendingImages.forEach((image) => URL.revokeObjectURL(image.previewUrl));
    pendingDocuments.forEach((document) => URL.revokeObjectURL(document.previewUrl));
    setPendingImages([]);
    setPendingDocuments([]);
  }

  function continuarRascunho(alvo: string) {
    if (alvo === "novo") {
      openCreateModal();
      return;
    }
    const registro = records.find((item) => String(item.id) === alvo);
    if (registro) {
      openEditModal(registro);
    } else {
      setErrorTitle("Rascunho sem registro");
      setError("O registro deste rascunho não existe mais. Você pode descartar o rascunho.");
    }
  }

  // Esc fecha a camada de cima: a pré-visualização de anexo, senão a janela de
  // cadastro (o que foi preenchido fica no rascunho). A confirmação e o
  // leitor de etiqueta tratam o próprio Esc.
  const camadaPorCima = buscaPessoa !== null || Boolean(confirmDialog) || leitor !== null;
  useEscapeToClose(Boolean(assetPreview) && !camadaPorCima, () => closeAssetPreview());
  useEscapeToClose(Boolean(modalMode) && !assetPreview && !camadaPorCima, () => resetModal());

  async function refreshAll() {
    await Promise.all([loadRecords(), loadLookups()]);
  }
  /**
   * Nos selects de bem patrimonial o rotulo traz o numero do tombo, nao o
   * codigo da etiqueta: a plaqueta lida e consultada na API para descobrir
   * a qual bem ela pertence.
   */
  async function selecionarBemPelaEtiqueta(
    campo: ModuleFieldConfig,
    opcoes: { value: string; label: string }[],
    codigo: string,
  ) {
    try {
      const response = await fetch(
        `/api/admin/plaquetas?per_page=1&codigo=${encodeURIComponent(codigo)}`,
        { headers: { Accept: "application/json" }, cache: "no-store" },
      );
      const payload = (await response.json().catch(() => null)) as {
        data?: Record<string, unknown>[];
        message?: string;
      } | null;
      if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
        return;
      }
      if (!response.ok) {
        throw new Error(payload?.message ?? `Falha ao consultar a etiqueta: ${response.status}`);
      }
      const plaqueta = payload?.data?.[0] ?? null;
      const bemId = plaqueta ? plaqueta.bem_patrimonial_id : null;
      const opcao =
        bemId === null || bemId === undefined
          ? null
          : (opcoes.find((item) => item.value === String(bemId)) ?? null);
      if (!opcao) {
        setErrorTitle("Etiqueta sem bem nesta lista");
        setError(
          `A etiqueta ${codigo} não corresponde a nenhuma opção de "${campo.label}" disponível aqui.`,
        );
        return;
      }
      updateField(campo, opcao.value);
      setMessageTitle("Etiqueta lida");
      setMessage(`${campo.label}: ${opcao.label}.`);
    } catch (fetchError) {
      setErrorTitle("Falha na leitura");
      setError(
        fetchError instanceof Error
          ? fetchError.message
          : "Não foi possível consultar a etiqueta lida.",
      );
    }
  }
  async function loadRecords() {
    setLoading(true);
    setError(null);
    setErrorTitle(null);
    try {
      const response = await buscarTudo(`/api/admin/${config.endpoint}`);
      const payload = (await response.json().catch(() => null)) as {
        data?: Record<string, unknown>[];
        message?: string;
      } | null;
      if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
        return;
      }
      if (!response.ok) {
        throw new Error(
          payload?.message ??
            `Falha ao consultar ${config.label.toLowerCase()}: ${response.status}`,
        );
      }
      setRecords(payload?.data ?? []);
    } catch (fetchError) {
      setErrorTitle("Falha na consulta");
      setError(
        fetchError instanceof Error
          ? fetchError.message
          : `Não foi possível consultar ${config.label.toLowerCase()}.`,
      );
    } finally {
      setLoading(false);
    }
  }
  async function loadLookups() {
    if (!config.lookups?.length) {
      return;
    }
    try {
      const entries = await Promise.all(
        config.lookups.map(async (lookup) => {
          const response = await buscarTudo(`/api/admin/${lookup.path}`);
          const payload = (await response.json().catch(() => null)) as {
            data?: Record<string, unknown>[];
          } | null;
          if (handleUnauthorizedClientResponse(response.status)) {
            return [lookup.key, []] as const;
          }
          if (!response.ok) {
            lookupsComFalha.current.add(lookup.key);
            return [lookup.key, []] as const;
          }
          lookupsComFalha.current.delete(lookup.key);
          return [lookup.key, payload?.data ?? []] as const;
        }),
      );
      setLookups(Object.fromEntries(entries));
    } catch {
      setLookups((current) => current);
    }
  }
  function getLookupLabel(lookupKey: string, id: unknown) {
    const lookup = config.lookups?.find((entry) => entry.key === lookupKey);
    // Ainda carregando: mostrar "#7" parecia erro de cadastro.
    if (lookup && lookups[lookupKey] === undefined && id !== null && id !== undefined) {
      return "…";
    }
    const item = lookups[lookupKey]?.find(
      (entry) => String(entry.id ?? "") === String(id ?? ""),
    );
    if (!lookup || !item) {
      return typeof id === "number" || typeof id === "string"
        ? `#${id}`
        : "Não informado";
    }
    return lookup.label(item);
  }
  function createInitialForm(record?: Record<string, unknown> | null) {
    const nextForm = Object.fromEntries(
      config.fields.map((field) => [
        field.name,
        applyFieldMask(
          field,
          record
            ? normalizeFieldValue(field, record[field.name])
            : getDefaultValue(field, empresaId),
        ),
      ]),
    ) as Record<string, string>;
    if (isAssetModule && record) {
      const descricao = String(record.descricao ?? "");
      nextForm.descricao = stripAssetDetailsFromDescription(descricao);
      return hydrateAssetDetailsFromDescription(descricao, nextForm);
    }
    return nextForm;
  }
  function resetModal() {
    descartarAnexosPendentes();
    setModalMode(null);
    setSelectedRecord(null);
    setForm(createInitialForm(null));
    setDataFimIndeterminada(false);
    setActiveStepIndex(0);
    setUploadingImages(false);
    setUploadingDocuments(false);
    setUploadDocumentType("DANFE");
    setDocumentTypeMenuOpen(false);
  }
  function openCreateModal() {
    setError(null);
    setSelectedRecord(null);
    const initialForm = createInitialForm(null);
    setForm(initialForm);
    setActiveStepIndex(0);
    setDataFimIndeterminada(false);
    setModalMode("create");
  }
  function openViewModal(record: Record<string, unknown>) {
    if (isAssetModule) {
      setFicha(record);
      return;
    }
    setError(null);
    setSelectedRecord(record);
    setForm(createInitialForm(record));
    setDataFimIndeterminada(
      isResponsabilidadeBensModule && !String(record.data_fim ?? "").trim(),
    );
    setActiveStepIndex(0);
    setModalMode("view");
  }
  function openEditModal(record: Record<string, unknown>) {
    setError(null);
    setSelectedRecord(record);
    setForm(createInitialForm(record));
    setDataFimIndeterminada(
      isResponsabilidadeBensModule && !String(record.data_fim ?? "").trim(),
    );
    setActiveStepIndex(0);
    setModalMode("edit");
  }
  function abrirBuscaPessoa(campo: ModuleFieldConfig) {
    const bem = isResponsabilidadeBensModule
      ? (lookups.bens ?? []).find((item) => String(item.id) === form.bem_patrimonial_id)
      : null;
    setBuscaPessoa({
      campo,
      filialId: String(bem?.filial_id ?? form.filial_id ?? ""),
      departamentoId: String(
        bem?.departamento_id ?? form.destino_departamento_id ?? form.departamento_id ?? "",
      ),
    });
  }
  function pessoaEscolhida(pessoa: ResponsavelEscolhido, veioDoNwbSystem: boolean) {
    const campo = buscaPessoa?.campo;
    setBuscaPessoa(null);
    setMessageTitle("Responsável");
    if (isResponsaveisModule) {
      const setor = pessoa.departamento_nome ? ` em ${pessoa.departamento_nome}` : "";
      rascunho.limpar();
      resetModal();
      setMessage(`${pessoa.nome} está em Responsáveis${setor}.${pessoa.cpf ? "" : " Falta o CPF: toque em editar para preencher."}`);
      void refreshAll();
      return;
    }
    if (!campo) return;
    setLookups((atuais) => ({
      ...atuais,
      responsaveis: [...(atuais.responsaveis ?? []).filter((item) => item.id !== pessoa.id), pessoa],
    }));
    updateField(campo, String(pessoa.id));
    setMessage(
      veioDoNwbSystem && !pessoa.cpf
        ? `${pessoa.nome} é responsável por este bem. Para usar termo de entrega, preencha o CPF em Responsáveis.`
        : `${pessoa.nome} é responsável por este bem.`,
    );
  }
  function updateField(field: ModuleFieldConfig, value: string) {
    setForm((current) => {
      const next = { ...current, [field.name]: applyFieldMask(field, value) };
      field.clearOnChange?.forEach((clearField) => {
        next[clearField] = "";
      });
      if (isAssetModule && ["moeda", "valor_moeda", "cotacao"].includes(field.name)) {
        return converterMoeda(current, next);
      }
      if (isTransferenciasBensModule && field.name === "bem_patrimonial_id") {
        const bemSelecionado = (lookups.bens ?? []).find(
          (bem) => String(bem.id ?? "") === String(value ?? ""),
        );
        if (bemSelecionado) {
          next.origem_unidade_administrativa_id = String(
            bemSelecionado.unidade_administrativa_id ?? "",
          );
          next.origem_departamento_id = String(
            bemSelecionado.departamento_id ?? "",
          );
          next.origem_local_id = String(bemSelecionado.local_id ?? "");
          next.origem_responsavel_id = String(
            bemSelecionado.responsavel_id ?? "",
          );
          if (!next.filial_id && bemSelecionado.filial_id) {
            next.filial_id = String(bemSelecionado.filial_id);
          }
        } else {
          next.origem_unidade_administrativa_id = "";
          next.origem_departamento_id = "";
          next.origem_local_id = "";
          next.origem_responsavel_id = "";
        }
      }
      return next;
    });
  }
  function buildPayload() {
    const payload = Object.fromEntries(
      config.fields.map((field) => {
        const rawValue = form[field.name];
        if (field.valueType === "number") {
          if (rawValue === "") {
            return [field.name, null];
          }
          return [field.name, Number(rawValue)];
        }
        if (field.type === "number" || field.type === "money") {
          if (rawValue === "") {
            return [field.name, null];
          }
          return [
            field.name,
            rawValue.includes(".") ? Number(rawValue) : Number(rawValue),
          ];
        }
        return [field.name, rawValue === "" ? null : rawValue];
      }),
    );

    if (isAssetModule) {
      payload.descricao = mergeAssetDescriptionWithDetails(
        String(payload.descricao ?? ""),
        form,
      );
    }

    return payload;
  }
  async function handleSubmit(options?: { closeAfterSave?: boolean }) {
    const closeAfterSave = options?.closeAfterSave ?? true;
    const endpoint =
      modalMode === "edit" && selectedRecord
        ? `/api/admin/${config.endpoint}/${selectedRecord.id}`
        : `/api/admin/${config.endpoint}`;
    const method = modalMode === "edit" ? "PUT" : "POST";
    const response = await enviar(endpoint, {
      method,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(buildPayload()),
    });
    const payload = (await response.json().catch(() => null)) as {
      data?: Record<string, unknown>;
      message?: string;
      errors?: Record<string, string[]>;
    } | null;
    if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
      return null;
    }
    if (!response.ok || !payload?.data) {
      const firstError = payload?.errors
        ? Object.values(payload.errors).flat().find(Boolean)
        : null;
      setErrorTitle("Falha ao salvar");
      setError(
        firstError ??
          payload?.message ??
          `Não foi possível salvar ${config.label.toLowerCase()}.`,
      );
      return null;
    }
    setMessageTitle(
      modalMode === "edit" ? "Alteração salva" : "Cadastro concluído",
    );
    // O rótulo do módulo é plural ("Bens Patrimoniais", "Inventários"):
    // "Bens Patrimoniais cadastrado" não concordava.
    setMessage(
      modalMode === "edit"
        ? `${config.label}: alterações salvas com sucesso.`
        : `${config.label}: cadastro salvo com sucesso.`,
    );
    rascunho.limpar();
    if (!closeAfterSave) {
      setSelectedRecord(payload.data);
      setForm(createInitialForm(payload.data));
      if (modalMode === "create") {
        setModalMode("edit");
      }
      await loadRecords();
      return payload.data;
    }
    resetModal();
    await loadRecords();
    return payload.data;
  }
  function goToPreviousStep() {
    setActiveStepIndex((current) => Math.max(current - 1, 0));
  }
  function goToNextStep() {
    setActiveStepIndex((current) =>
      Math.min(current + 1, modalSteps.length - 1),
    );
  }
  async function handlePrimaryAction() {
    if (hasSteps && activeStepIndex < modalSteps.length - 1) {
      goToNextStep();
      return;
    }
    if (!isReadOnly && isAssetAttachmentsStep) {
      const savedRecord = await handleSubmit({ closeAfterSave: false });
      if (!savedRecord?.id) {
        return;
      }
      const uploadsOk = await flushPendingUploads(Number(savedRecord.id));
      if (!uploadsOk) {
        return;
      }
      rascunho.limpar();
      // Salvar o bem novo passa o formulário para edição enquanto os anexos sobem,
      // e isso abre outro rascunho, com o número do registro.
      apagarRascunho(`${prefixoDoEscopo(usuario, empresaAtivaId, escopoRascunho)}${savedRecord.id}`);
      resetModal();
      await loadRecords();
      return;
    }
    if (isReadOnly) {
      resetModal();
      return;
    }
    if (isResponsaveisModule && hasResponsavelFieldErrors) {
      setErrorTitle("Campos inválidos");
      setError("Corrija CPF e telefone antes de salvar.");
      return;
    }
    await handleSubmit();
  }
  function requestPrimaryAction() {
    if (isReadOnly || (hasSteps && activeStepIndex < modalSteps.length - 1)) {
      void handlePrimaryAction();
      return;
    }
    if (isResponsaveisModule && hasResponsavelFieldErrors) {
      void handlePrimaryAction();
      return;
    }
    const title = modalMode === "edit" ? "Confirmar alteração" : "Confirmar salvamento";
    const description =
      modalMode === "edit"
        ? "Os dados do registro serão atualizados."
        : "O novo registro será criado no sistema.";
    setConfirmDialog({
      title,
      description,
      confirmLabel: modalMode === "edit" ? "Salvar alterações" : "Salvar cadastro",
      tone: "primary",
      action: async () => {
        await handlePrimaryAction();
      },
    });
  }
  async function handleDelete(record: Record<string, unknown>) {
    setConfirmDialog({
      title: `Excluir ${config.label.toLowerCase()}`,
      description:
        "Essa a\u00e7\u00e3o remove o registro selecionado do sistema. Deseja continuar?",
      confirmLabel: "Excluir",
      tone: "danger",
      action: async () => {
        const response = await fetch(
          `/api/admin/${config.endpoint}/${record.id}`,
          { method: "DELETE", headers: { Accept: "application/json" } },
        );
        const payload = (await response.json().catch(() => null)) as {
          message?: string;
        } | null;
        if (
          handleUnauthorizedClientResponse(response.status, payload?.message)
        ) {
          return;
        }
        if (!response.ok) {
          setErrorTitle("Falha na exclusão");
          setError(
            payload?.message ??
              `Não foi possível excluir ${config.label.toLowerCase()}.`,
          );
          return;
        }
        setMessageTitle("Registro removido");
        setMessage(payload?.message ?? `${config.label} removido com sucesso.`);
        await loadRecords();
      },
    });
  }
  async function refreshSelectedRecord() {
    if (!selectedRecord?.id) {
      return;
    }
    const response = await fetch(
      `/api/admin/${config.endpoint}/${selectedRecord.id}`,
      { headers: { Accept: "application/json" }, cache: "no-store" },
    );
    const payload = (await response.json().catch(() => null)) as {
      data?: Record<string, unknown>;
      message?: string;
    } | null;
    if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
      throw new Error("Sessão expirada.");
    }
    if (!response.ok || !payload?.data) {
      throw new Error(
        payload?.message ??
          `Não foi possível atualizar ${config.label.toLowerCase()}.`,
      );
    }
    const refreshedRecord = payload.data;
    setSelectedRecord(refreshedRecord);
    setRecords((current) =>
      current.map((item) =>
        String(item.id) === String(refreshedRecord.id) ? refreshedRecord : item,
      ),
    );
  }
  async function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const campo = event.target;
    if (!campo.files?.length) {
      return;
    }
    const files = await Promise.all(Array.from(campo.files).map((file) => reduzirFoto(file)));
    setError(null);
    setErrorTitle(null);
    if (!selectedRecord?.id) {
      const remainingSlots = Math.max(0, 5 - totalImageCount);
      if (remainingSlots === 0) {
        setErrorTitle("Limite de imagens");
        setError("Este bem permite no máximo 5 imagens.");
        campo.value = "";
        return;
      }
      const queuedFiles = files
        .slice(0, remainingSlots)
        .map((file) => ({
          id: createPendingUploadId("pending-image"),
          file,
          name: file.name,
          previewUrl: URL.createObjectURL(file),
        }));
      setPendingImages((current) => [...current, ...queuedFiles]);
      setMessageTitle("Upload de imagens");
      setMessage(
        queuedFiles.length === 1
          ? "1 imagem preparada para envio."
          : `${queuedFiles.length} imagens preparadas para envio.`,
      );
      campo.value = "";
      return;
    }
    const formData = new FormData();
    files.forEach((file) => {
      formData.append("imagens[]", file);
    });
    setUploadingImages(true);
    try {
      const response = await fetch(
        `/api/admin/${config.endpoint}/${selectedRecord.id}/imagens`,
        { method: "POST", body: formData },
      );
      const payload = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
        return;
      }
      if (!response.ok) {
        throw new Error(
          payload?.message ?? "Não foi possível enviar as imagens do bem.",
        );
      }
      setMessageTitle("Upload de imagens");
      setMessage(payload?.message ?? "Imagens enviadas com sucesso.");
      await refreshSelectedRecord();
    } catch (uploadError) {
      setErrorTitle("Falha no upload de imagens");
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Não foi possível enviar as imagens do bem.",
      );
    } finally {
      campo.value = "";
      setUploadingImages(false);
    }
  }
  async function handleDocumentUpload(event: ChangeEvent<HTMLInputElement>) {
    const campo = event.target;
    if (!campo.files?.length) {
      return;
    }
    // Documento fotografado precisa continuar legível.
    const files = await Promise.all(Array.from(campo.files).map((file) => reduzirFoto(file, 2400)));
    setError(null);
    setErrorTitle(null);
    if (!selectedRecord?.id) {
      const queuedFiles = files.map((file) => ({
        id: createPendingUploadId("pending-document"),
        file,
        name: file.name,
        tipoDocumento: uploadDocumentType,
        previewUrl: URL.createObjectURL(file),
        mimeType: file.type,
      }));
      setPendingDocuments((current) => [...current, ...queuedFiles]);
      setMessageTitle("Upload de Nota Fiscal");
      setMessage(
        queuedFiles.length === 1
          ? "1 documento preparado para envio."
          : `${queuedFiles.length} documentos preparados para envio.`,
      );
      campo.value = "";
      return;
    }
    const formData = new FormData();
    files.forEach((file) => {
      formData.append("documentos[]", file);
    });
    formData.append("tipo_documento", uploadDocumentType);
    setUploadingDocuments(true);
    try {
      const response = await fetch(
        `/api/admin/${config.endpoint}/${selectedRecord.id}/documentos`,
        { method: "POST", body: formData },
      );
      const payload = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
        return;
      }
      if (!response.ok) {
        throw new Error(
          payload?.message ?? "Não foi possível enviar os documentos do bem.",
        );
      }
      setMessageTitle("Upload de Nota Fiscal");
      setMessage(payload?.message ?? "Documentos enviados com sucesso.");
      await refreshSelectedRecord();
    } catch (uploadError) {
      setErrorTitle("Falha no upload da Nota Fiscal");
      setError(
        uploadError instanceof Error
          ? uploadError.message
          : "Não foi possível enviar os documentos do bem.",
      );
    } finally {
      campo.value = "";
      setUploadingDocuments(false);
    }
  }
  async function handleImageDelete(imageId: unknown) {
    if (!imageId) {
      return;
    }
    if (!selectedRecord?.id || pendingImages.some((image) => image.id === String(imageId))) {
      setPendingImages((current) => {
        const target = current.find((image) => image.id === String(imageId));
        if (target) {
          URL.revokeObjectURL(target.previewUrl);
        }
        return current.filter((image) => image.id !== String(imageId));
      });
      setMessageTitle("Imagem removida");
      setMessage("Imagem removida da fila de envio.");
      return;
    }
    setConfirmDialog({
      title: "Remover imagem",
      description:
        "A imagem será desvinculada do patrimônio e removida do armazenamento. Deseja continuar?",
      confirmLabel: "Remover",
      tone: "danger",
      action: async () => {
        setError(null);
        setErrorTitle(null);
        try {
          const response = await fetch(
            `/api/admin/${config.endpoint}/${selectedRecord.id}/imagens/${imageId}`,
            { method: "DELETE", headers: { Accept: "application/json" } },
          );
          const payload = (await response.json().catch(() => null)) as {
            message?: string;
          } | null;
          if (
            handleUnauthorizedClientResponse(response.status, payload?.message)
          ) {
            return;
          }
          if (!response.ok) {
            throw new Error(
              payload?.message ?? "Não foi possível remover a imagem do bem.",
            );
          }
          setMessageTitle("Imagem removida");
          setMessage(payload?.message ?? "Imagem removida com sucesso.");
          await refreshSelectedRecord();
        } catch (deleteError) {
          setErrorTitle("Falha ao remover imagem");
          setError(
            deleteError instanceof Error
              ? deleteError.message
              : "Não foi possível remover a imagem do bem.",
          );
        }
      },
    });
  }
  async function handleDocumentDelete(documentId: unknown) {
    if (!documentId) {
      return;
    }
    if (!selectedRecord?.id || pendingDocuments.some((document) => document.id === String(documentId))) {
      setPendingDocuments((current) => {
        const target = current.find(
          (document) => document.id === String(documentId),
        );
        if (target) {
          URL.revokeObjectURL(target.previewUrl);
        }
        return current.filter((document) => document.id !== String(documentId));
      });
      setMessageTitle("Nota Fiscal removida");
      setMessage("Documento removido da fila de envio.");
      return;
    }
    setConfirmDialog({
      title: "Remover documento fiscal",
      description:
        "O arquivo da Nota Fiscal será removido do patrimônio. Deseja continuar?",
      confirmLabel: "Remover",
      tone: "danger",
      action: async () => {
        setError(null);
        setErrorTitle(null);
        try {
          const response = await fetch(
            `/api/admin/${config.endpoint}/${selectedRecord.id}/documentos/${documentId}`,
            { method: "DELETE", headers: { Accept: "application/json" } },
          );
          const payload = (await response.json().catch(() => null)) as {
            message?: string;
          } | null;
          if (
            handleUnauthorizedClientResponse(response.status, payload?.message)
          ) {
            return;
          }
          if (!response.ok) {
            throw new Error(
              payload?.message ??
                "Não foi possível remover o documento do bem.",
            );
          }
          setMessageTitle("Nota Fiscal removida");
          setMessage(payload?.message ?? "Documento removido com sucesso.");
          await refreshSelectedRecord();
        } catch (deleteError) {
          setErrorTitle("Falha ao remover Nota Fiscal");
          setError(
            deleteError instanceof Error
              ? deleteError.message
              : "Não foi possível remover o documento do bem.",
          );
        }
      },
    });
  }
  async function handleConfirmAction() {
    if (!confirmDialog) {
      return;
    }
    setConfirmBusy(true);
    try {
      await confirmDialog.action();
      setConfirmDialog(null);
    } finally {
      setConfirmBusy(false);
    }
  }
  function openAssetPreview(preview: AssetPreviewState) {
    setAssetPreview(preview);
  }
  function closeAssetPreview() {
    setAssetPreview(null);
  }
  function handleDocumentTypeSelect(tipoDocumento: string) {
    setUploadDocumentType(tipoDocumento);
    setDocumentTypeMenuOpen(false);
    setTimeout(() => {
      const input = document.getElementById(
        documentInputId,
      ) as HTMLInputElement | null;
      input?.click();
    }, 0);
  }
  function canRenderDocumentInline(preview: AssetPreviewState | null) {
    if (!preview || preview.type !== "document") {
      return false;
    }
    const mimeType = String(preview.mimeType ?? "").toLowerCase();
    const url = preview.url.toLowerCase();
    return (
      mimeType.includes("pdf") ||
      mimeType.includes("xml") ||
      url.endsWith(".pdf") ||
      url.endsWith(".xml")
    );
  }
  async function handleSetPrincipalImage(imageId: unknown) {
    if (!selectedRecord?.id || !imageId) {
      return;
    }
    setError(null);
    setErrorTitle(null);
    try {
      const response = await fetch(
        `/api/admin/${config.endpoint}/${selectedRecord.id}/imagens/${imageId}/principal`,
        { method: "PATCH", headers: { Accept: "application/json" } },
      );
      const payload = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
        return;
      }
      if (!response.ok) {
        throw new Error(
          payload?.message ?? "Não foi possível definir a imagem principal.",
        );
      }
      setMessageTitle("Imagem principal definida");
      setMessage(payload?.message ?? "Imagem principal definida com sucesso.");
      await refreshSelectedRecord();
    } catch (principalError) {
      setErrorTitle("Falha ao definir imagem principal");
      setError(
        principalError instanceof Error
          ? principalError.message
          : "Não foi possível definir a imagem principal.",
      );
    }
  }
  async function handleMoveImage(
    imageId: unknown,
    direction: "previous" | "next",
  ) {
    if (!selectedRecord?.id || !imageId) {
      return;
    }
    const ids = selectedImages.map((imagem) => Number(imagem.id));
    const currentIndex = ids.findIndex((id) => id === Number(imageId));
    if (currentIndex === -1) {
      return;
    }
    const targetIndex =
      direction === "previous" ? currentIndex - 1 : currentIndex + 1;
    if (targetIndex < 0 || targetIndex >= ids.length) {
      return;
    }
    const nextIds = [...ids];
    [nextIds[currentIndex], nextIds[targetIndex]] = [
      nextIds[targetIndex],
      nextIds[currentIndex],
    ];
    setError(null);
    setErrorTitle(null);
    try {
      const response = await fetch(
        `/api/admin/${config.endpoint}/${selectedRecord.id}/imagens/ordenacao`,
        {
          method: "PUT",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ imagens: nextIds }),
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
        return;
      }
      if (!response.ok) {
        throw new Error(
          payload?.message ?? "Não foi possível reordenar as imagens.",
        );
      }
      setMessageTitle("Ordem das imagens");
      setMessage(
        payload?.message ?? "Ordem das imagens atualizada com sucesso.",
      );
      await refreshSelectedRecord();
    } catch (reorderError) {
      setErrorTitle("Falha ao reordenar imagens");
      setError(
        reorderError instanceof Error
          ? reorderError.message
          : "Não foi possível reordenar as imagens.",
      );
    }
  }
  async function handleDocumentTypeChange(
    documentId: unknown,
    tipoDocumento: string,
  ) {
    if (!documentId) {
      return;
    }
    if (!selectedRecord?.id) {
      setPendingDocuments((current) =>
        current.map((document) =>
          document.id === String(documentId)
            ? { ...document, tipoDocumento }
            : document,
        ),
      );
      return;
    }
    setError(null);
    setErrorTitle(null);
    try {
      const response = await fetch(
        `/api/admin/${config.endpoint}/${selectedRecord.id}/documentos/${documentId}`,
        {
          method: "PATCH",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ tipo_documento: tipoDocumento }),
        },
      );
      const payload = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
        return;
      }
      if (!response.ok) {
        throw new Error(
          payload?.message ?? "Não foi possível atualizar o tipo do documento.",
        );
      }
      setMessageTitle("Tipo do documento");
      setMessage(
        payload?.message ?? "Tipo do documento atualizado com sucesso.",
      );
      await refreshSelectedRecord();
    } catch (documentTypeError) {
      setErrorTitle("Falha ao atualizar tipo do documento");
      setError(
        documentTypeError instanceof Error
          ? documentTypeError.message
          : "Não foi possível atualizar o tipo do documento.",
      );
    }
  }
  /** Um arquivo por envio: o que subiu sai da fila, e tentar de novo só reenvia o que falta. */
  async function flushPendingUploads(recordId: number) {
    if (!pendingImages.length && !pendingDocuments.length) {
      return true;
    }
    async function enviar(caminho: string, dados: FormData, nome: string) {
      const response = await fetch(
        `/api/admin/${config.endpoint}/${recordId}/${caminho}`,
        { method: "POST", body: dados },
      );
      const payload = (await response.json().catch(() => null)) as {
        message?: string;
      } | null;
      if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
        return false;
      }
      if (!response.ok) {
        const motivo =
          response.status === 413
            ? "o arquivo é grande demais."
            : (payload?.message ?? "o servidor não respondeu.");
        throw new Error(`${nome}: ${motivo}`);
      }
      return true;
    }
    try {
      setUploadingImages(pendingImages.length > 0);
      for (const image of pendingImages) {
        const dados = new FormData();
        dados.append("imagens[]", image.file);
        if (!(await enviar("imagens", dados, image.name))) {
          return false;
        }
        URL.revokeObjectURL(image.previewUrl);
        setPendingImages((current) => current.filter((item) => item.id !== image.id));
      }
      setUploadingImages(false);
      setUploadingDocuments(pendingDocuments.length > 0);
      for (const document of pendingDocuments) {
        const dados = new FormData();
        dados.append("documentos[]", document.file);
        dados.append("tipo_documento", document.tipoDocumento);
        if (!(await enviar("documentos", dados, document.name))) {
          return false;
        }
        URL.revokeObjectURL(document.previewUrl);
        setPendingDocuments((current) => current.filter((item) => item.id !== document.id));
      }
      setMessageTitle("Anexos enviados");
      setMessage("Imagens e documentos vinculados ao bem com sucesso.");
      return true;
    } catch (uploadError) {
      const motivo =
        uploadError instanceof TypeError || !(uploadError instanceof Error)
          ? "a internet falhou."
          : uploadError.message;
      setMessage(null);
      setErrorTitle("O bem foi salvo, mas falta anexo");
      setError(`Não enviado: ${motivo} Toque em Concluir para tentar de novo.`);
      return false;
    } finally {
      setUploadingImages(false);
      setUploadingDocuments(false);
    }
  }
  return (
    <>
      
      <SystemFeedbackStack
        error={error}
        message={message}
        errorTitle={errorTitle}
        messageTitle={messageTitle}
        onCloseError={() => {
          setError(null);
          setErrorTitle(null);
        }}
        onCloseMessage={() => {
          setMessage(null);
          setMessageTitle(null);
        }}
      />
      {ficha ? (
        <FichaBem
          bem={ficha}
          rotulo={getLookupLabel}
          onFechar={() => setFicha(null)}
          onEditar={() => {
            setFicha(null);
            openEditModal(ficha);
          }}
          onDuplicar={
            ficha.status_bem === "baixado"
              ? undefined
              : () => {
                  setFicha(null);
                  void loadLookups();
                  setBemDuplicado(ficha);
                }
          }
        />
      ) : null}
      {bemDuplicado ? (
        <DuplicarBem
          bem={bemDuplicado}
          plaquetas={lookups.plaquetas_disponiveis ?? []}
          onFechar={() => setBemDuplicado(null)}
          onSalvo={(texto) => {
            setBemDuplicado(null);
            setMessageTitle("Bem duplicado");
            setMessage(texto);
            void refreshAll();
          }}
        />
      ) : null}
      {buscaPessoa ? (
        <BuscarPessoaNwb
          filialId={buscaPessoa.filialId}
          departamentoId={buscaPessoa.departamentoId}
          onFechar={() => setBuscaPessoa(null)}
          onEscolher={pessoaEscolhida}
        />
      ) : null}
      <LeitorCodigo
        aberto={leitor !== null}
        onFechar={() => setLeitor(null)}
        titulo={leitor?.campo.label ? `Ler etiqueta: ${leitor.campo.label}` : "Ler etiqueta"}
        descricao="Aponte a câmera para o código de barras ou o QR Code da plaqueta."
        validar={(codigo) =>
          leitor &&
          leitor.campo.lookupKey !== "bens" &&
          !opcaoDaEtiqueta(leitor.opcoes, codigo)
            ? `Nenhuma opção de "${leitor.campo.label}" corresponde ao código ${codigo}.`
            : null
        }
        onLer={(codigo) => {
          if (!leitor) {
            return;
          }
          const opcao = opcaoDaEtiqueta(leitor.opcoes, codigo);
          if (opcao) {
            updateField(leitor.campo, opcao.value);
            setMessageTitle("Etiqueta lida");
            setMessage(`${leitor.campo.label}: ${opcao.label}.`);
            return;
          }
          if (leitor.campo.lookupKey === "bens") {
            void selecionarBemPelaEtiqueta(leitor.campo, leitor.opcoes, codigo);
          }
        }}
      />

      <section
        className={[
          "panel-surface rounded-[22px] md:rounded-[28px]",
          isCompactHeader ? "p-3.5 md:p-5" : "p-4 md:p-6",
        ].join(" ")}
      >
        
        <div
          className={[
            "flex flex-col lg:flex-row lg:items-start lg:justify-between",
            isCompactHeader ? "gap-3.5" : "gap-5",
          ].join(" ")}
        >
          
          <div>
            
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
              {config.label}
            </p>
            <h2
              className={[
                "font-semibold tracking-[-0.045em] text-[var(--ink)]",
                isCompactHeader
                  ? "mt-1 text-[1.2rem] md:text-[1.36rem]"
                  : "mt-1.5 text-[1.35rem] md:text-[1.6rem]",
              ].join(" ")}
            >
              {config.summary}
            </h2>
            {!isCompactHeader ? (
              <p className="mt-2.5 hidden max-w-3xl text-[13px] md:block leading-6 text-[var(--muted)]">
                
                {DESCRICAO_DA_TELA[config.key] ?? "Cadastros da empresa ativa."}
              </p>
            ) : null}
            {config.key === "inventarios" ? <AvisoBemOuInventario /> : null}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {config.allowCreate !== false ? (
              <BotaoPermitido exige={`${moduloPermissao}.criar`}
                type="button"
                onClick={openCreateModal}
                className="inline-flex h-10 items-center justify-center rounded-full bg-[var(--accent)] px-4.5 text-[13px] font-semibold text-white transition hover:opacity-90"
              >
                {config.createLabel}
              </BotaoPermitido>
            ) : null}
            {isTipoProdutoModule ? (
              <select
                value={tipoBemFiltro}
                onChange={(event) => setTipoBemFiltro(event.target.value)}
                className="h-10 min-w-[180px] rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-3 text-[13px] font-medium text-[var(--ink)] shadow-sm outline-none transition hover:border-[var(--accent)] focus:border-[var(--accent)]"
              >
                <option value="">Tipo do bem: todos</option>
                {tipoBemFiltroOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : null}
            <button
              type="button"
              onClick={() => void refreshAll()}
              className="inline-flex h-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-4.5 text-[13px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              
              Atualizar
            </button>
          </div>
        </div>
        {isPlaquetasModule ? (
          <section className="mt-6 rounded-[24px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] p-4 md:p-5">
            
            <div className="flex flex-col gap-1.5 md:flex-row md:items-end md:justify-between">
              
              <div>
                
                <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                  Modelo da etiqueta patrimonial
                </p>
                <p className="mt-1 text-[13px] leading-5 text-[var(--muted)]">
                  
                  Layout da plaqueta no padrão físico de patrimônio, com número
                  visível e código de barras para leitura.
                </p>
              </div>
              <p className="text-[12px] font-medium text-[var(--muted)]">
                A leitura pode abrir a consulta pública do item no celular.
              </p>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              
              {plaquetaPreviewItems.map((item) => (
                <PatrimonioEtiquetaCard
                  key={item.id}
                  numeroPlaqueta={item.numeroPlaqueta}
                  barcodeValue={item.barcodeValue}
                  empresaNome={item.empresaNome}
                  logoSrc={item.logoSrc}
                  className="h-[104px] w-full max-w-[290px] shadow-none"
                />
              ))}
            </div>
          </section>
        ) : null}
        <RascunhosPendentes
          escopo={escopoRascunho}
          oculto={loading || Boolean(modalMode)}
          onAbrir={continuarRascunho}
        />
        <div
          className={[
            "flex flex-wrap items-center justify-between gap-3",
            isCompactHeader ? "mt-4" : "mt-6",
          ].join(" ")}
        >
          <input
            type="search"
            value={busca}
            onChange={(event) => {
              setBusca(event.target.value);
              setPaginaAtual(1);
            }}
            placeholder="Buscar nesta lista"
            aria-label={`Buscar em ${config.label}`}
            className="admin-input h-10 w-full sm:max-w-[340px]"
          />
          {!loading ? (
            <p className="text-[12px] text-[var(--muted)]">
              {filteredRecords.length === records.length
                ? `${records.length} registro(s)`
                : `${filteredRecords.length} de ${records.length} registro(s)`}
            </p>
          ) : null}
        </div>
        <div className="mt-3 overflow-hidden rounded-[24px] border border-[var(--line)]">
          
          <div className="overflow-x-auto">
            <table className="min-w-full border-collapse"><thead>
                
                <tr className="bg-[var(--nc-surface-elevated)] text-left text-[11px] uppercase tracking-[0.16em] text-[var(--muted)]">
                  
                  {config.columns.map((column) => (
                    <th key={column.label} className="px-4 py-3.5">
                      
                      {column.label}
                    </th>
                  ))}
                  <th className="px-4 py-3.5 text-right">Ações</th>
                </tr>
              </thead><tbody>
                
                {loading ? (
                  <tr>
                    
                    <td
                      colSpan={config.columns.length + 1}
                      className="px-4 py-8 text-center text-sm text-[var(--muted)]"
                    >
                      
                      Carregando dados...
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredRecords.length === 0 ? (
                      <tr>
                        
                        <td
                          colSpan={config.columns.length + 1}
                          className="px-4 py-8 text-center text-sm text-[var(--muted)]"
                        >
                          
                          {busca.trim()
                            ? `Nenhum registro encontrado para "${busca.trim()}".`
                            : config.emptyMessage}
                        </td>
                      </tr>
                    ) : (
                      registrosDaPagina.map((record, index) => {
                        const fallbackKey = `${record.id ?? 'no-id'}::${record.nome ?? record.descricao ?? index}`;
                        return (
                          <tr
                            key={String(record.id ?? fallbackKey)}
                            className="border-t border-[var(--line)] text-[13px] text-[var(--ink)]"
                          >
                            
                            {config.columns.map((column) => (
                              <td
                                key={column.label}
                                className="px-4 py-3.5 align-top"
                              >
                                
                                {column.render(record, {
                                  lookups,
                                  getLookupLabel,
                                  recarregar: () => void loadRecords(),
                                  abrir: openViewModal,
                                })}
                              </td>
                            ))}
                            <td className="px-4 py-3.5">
                              
                              <div className="flex items-center justify-end gap-2">
                                
                                <button
                                  type="button"
                                  onClick={() => openViewModal(record)}
                                  className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--nc-card)] text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
                                  aria-label={`Visualizar ${config.label.toLowerCase()}`}
                                  title="Visualizar"
                                >
                                  
                                  <EyeIcon />
                                </button>
                                <BotaoPermitido exige={`${moduloPermissao}.atualizar`}
                                  type="button"
                                  onClick={() => openEditModal(record)}
                                  className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--nc-card)] text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
                                  aria-label={`Editar ${config.label.toLowerCase()}`}
                                  title="Editar"
                                >
                                  
                                  <PencilIcon />
                                </BotaoPermitido>
                                {isAssetModule && record.status_bem !== "baixado" ? (
                                  <BotaoPermitido exige="bens.criar"
                                    type="button"
                                    onClick={() => {
                                      // As etiquetas livres mudam a cada cadastro.
                                      void loadLookups();
                                      setBemDuplicado(record);
                                    }}
                                    className="inline-flex h-8.5 items-center justify-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-2.5 text-[12px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
                                    title="Cadastrar outra peça igual, mudando a etiqueta e o número de série"
                                  >
                                    <CopyIcon className="h-4 w-4" />
                                    Duplicar
                                  </BotaoPermitido>
                                ) : null}
                                <BotaoPermitido exige={`${moduloPermissao}.excluir`}
                                  type="button"
                                  onClick={() => void handleDelete(record)}
                                  className="inline-flex h-8.5 w-8.5 items-center justify-center rounded-full border border-[rgba(190,18,60,0.15)] bg-[var(--nc-card)] text-[var(--rose)] transition hover:border-[rgba(190,18,60,0.35)] hover:bg-[rgba(190,18,60,0.06)]"
                                  aria-label={`Excluir ${config.label.toLowerCase()}`}
                                  title="Excluir"
                                >
                                  
                                  <TrashIcon />
                                </BotaoPermitido>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </>
                )}
              </tbody></table>
          </div>
        </div>
        {totalPaginas > 1 ? (
          <div className="mt-3 flex items-center justify-end gap-3 text-[13px] text-[var(--muted)]">
            <button
              type="button"
              className="admin-btn-secondary"
              disabled={paginaVisivel <= 1}
              onClick={() => setPaginaAtual(paginaVisivel - 1)}
            >
              Anterior
            </button>
            <span>
              Página {paginaVisivel} de {totalPaginas}
            </span>
            <button
              type="button"
              className="admin-btn-secondary"
              disabled={paginaVisivel >= totalPaginas}
              onClick={() => setPaginaAtual(paginaVisivel + 1)}
            >
              Próxima
            </button>
          </div>
        ) : null}
      </section>
      {modalMode ? (
        <div className="admin-modal-overlay">
          
          <div
            className={`panel-surface admin-modal-shell ${config.modalMaxWidthClassName ?? "admin-modal-shell--lg"} rounded-[24px] p-3 md:p-3.5 shadow-[0_24px_70px_rgba(15,23,42,0.16)]`}
          >
            
            <div className="flex flex-col gap-2.5 border-b border-[var(--line)] pb-2.5 sm:flex-row sm:items-start sm:justify-between">
              
              <div>
                
                <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                  {config.label}
                </p>
                <h3 className="mt-1 text-[1.16rem] font-semibold tracking-[-0.04em] text-[var(--ink)] md:text-[1.28rem]">
                  
                  {modalMode === "create"
                    ? config.createLabel
                    : modalMode === "edit"
                      ? `Editar ${config.label.toLowerCase()}`
                      : `Visualizar ${config.label.toLowerCase()}`}
                </h3>
                <p className="mt-1 max-w-2xl text-[12px] leading-5 text-[var(--muted)]">
                  
                  {isReadOnly ? 'Somente consulta.' : 'Preencha os dados e salve.'}
                  {nomeEmpresaAtiva ? <> Empresa: <b className="text-[var(--ink)]">{nomeEmpresaAtiva}</b></> : null}
                </p>
              </div>
              <button
                type="button"
                onClick={resetModal}
                className="inline-flex h-9 items-center justify-center self-start rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-4 text-[13px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                
                Fechar
              </button>
            </div>
            <AvisoRascunho rascunho={rascunho} aoRecomecar={descartarAnexosPendentes} />
            <div className="admin-modal-content mt-2.5 pr-1">
              
              {hasSteps ? (
                <div className="rounded-[18px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] p-2.5 md:p-3">
                  
                  <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between">
                    
                    <div>
                      
                      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)] max-md:hidden">
                        Etapas do cadastro
                      </p>
                      <p className="mt-0.5 text-[12px] leading-4.5 text-[var(--muted)] max-md:hidden">
                        
                        {currentStep?.description ??
                          "Cadastro dividido em etapas para facilitar a leitura."}
                      </p>
                    </div>
                    <p className="text-[13px] font-semibold text-[var(--ink)]">
                      
                      Etapa {activeStepIndex + 1} de {modalSteps.length}
                      <span className="md:hidden">: {currentStep?.label}</span>
                    </p>
                  </div>
                  <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1">
                    
                    {modalSteps.map((step, index) => {
                      const isActive = index === activeStepIndex;
                      const isCompleted = index < activeStepIndex;
                      return (
                        <button
                          key={step.key}
                          type="button"
                          aria-label={`Etapa ${index + 1}: ${step.label}`}
                          aria-current={isActive ? "step" : undefined}
                          onClick={() => setActiveStepIndex(index)}
                          className={`flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2.5 rounded-[16px] border px-2.5 py-1.5 text-left transition md:justify-start md:py-2 ${isActive ? "border-[var(--blue)] bg-[rgba(37,99,235,0.08)]" : isCompleted ? "border-[rgba(34,197,94,0.18)] bg-[rgba(74,222,128,0.08)]" : "border-[var(--line)] bg-[var(--nc-card)] hover:border-[var(--blue)]"}`}
                        >
                          
                          <span
                            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${isActive ? "bg-[var(--blue)] text-white" : isCompleted ? "bg-[var(--mint-deep)] text-white" : "bg-[var(--nc-surface-interactive)] text-[var(--muted)]"}`}
                          >
                            
                            {index + 1}
                          </span>
                          <span className="min-w-0 max-md:hidden">
                            
                            <span className="block text-[13px] font-semibold leading-4 text-[var(--ink)]">
                              {step.label}
                            </span>
                            {step.description ? (
                              <span className="hidden">
                                {step.description}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
              <div
                className={`mt-2.5 grid gap-3 ${hasSteps ? steppedBodyMinHeightClassName : ""}`}
              >
                
                <div className="grid gap-3">
                  
                  <div className="h-full rounded-[18px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] p-3">
                    
                    {isAssetAttachmentsStep ? (
                      <div className="grid gap-3 lg:grid-cols-2">
                        
                        <section className="rounded-[18px] border border-[var(--line)] bg-[var(--nc-card)] p-3.5">
                          
                          <div className="flex items-start justify-between gap-3 max-md:flex-col">
                            
                            <div>
                              
                              <div className="flex items-center gap-2">
                                
                                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                                  Imagens do patrimônio
                                </p>
                                {isAssetModule ? (
                                  <span className="rounded-full bg-[rgba(37,99,235,0.08)] px-2 py-0.5 text-[10px] font-semibold text-[var(--blue)]">
                                    
                                    {totalImageCount}/5
                                  </span>
                                ) : null}
                              </div>
                              <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                                
                                Até 5 fotos do bem. Os arquivos selecionados
                                serão enviados ao concluir.
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              
                              <input
                                id={imageInputId}
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                multiple
                                className="hidden"
                                onChange={handleImageUpload}
                                disabled={
                                  uploadingImages || totalImageCount >= 5
                                }
                              />
                              {/* No celular, "capture" abre a camera traseira direto; o botao
                                  acima continua levando a galeria e aos arquivos. */}
                              <input
                                id={`${imageInputId}-camera`}
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={handleImageUpload}
                                disabled={
                                  uploadingImages || totalImageCount >= 5
                                }
                              />
                              <label
                                htmlFor={`${imageInputId}-camera`}
                                title="Tirar foto com a camera"
                                className={`inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-xs font-semibold transition md:hidden ${uploadingImages || totalImageCount >= 5 ? "bg-[#dbe3f1] text-[var(--muted)]" : "border border-[var(--line)] bg-[var(--nc-card)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]"}`}
                              >
                                <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                                  <path d="M4 8.5h3l1.5-2h7L17 8.5h3a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z" />
                                  <circle cx="12" cy="13.5" r="3.2" />
                                </svg>
                                Tirar foto
                              </label>
                              <label
                                htmlFor={imageInputId}
                                className={`inline-flex h-9 cursor-pointer items-center justify-center rounded-full px-3 text-xs font-semibold transition ${uploadingImages || totalImageCount >= 5 ? "bg-[#dbe3f1] text-[var(--muted)]" : "border border-[var(--line)] bg-[var(--nc-card)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]"}`}
                              >
                                
                                {uploadingImages
                                  ? "Enviando..."
                                  : "Adicionar"}
                              </label>
                            </div>
                          </div>
                          <div className="mt-2.5">
                            
                            {selectedImages.length > 0 ||
                            pendingImages.length > 0 ? (
                              <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-3">
                                
                                {selectedImages.map((imagem, index) => (
                                  <div
                                    key={String(
                                      imagem.id ??
                                        imagem.url ??
                                        `${selectedRecord?.id}-img-${index}`,
                                    )}
                                    className="group overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] cursor-pointer"
                                    onClick={() =>
                                      openAssetPreview({
                                        type: "image",
                                        url: String(imagem.url ?? ""),
                                        name: String(
                                          imagem.nome_original ??
                                            "Imagem do patrimonio",
                                        ),
                                        mimeType: String(
                                          imagem.mime_type ?? "",
                                        ),
                                      })
                                    }
                                    title="Visualizar imagem"
                                  >
                                    
                                    <div className="relative aspect-square bg-[var(--nc-surface-interactive)]">
                                      
                                      <div className="absolute left-1.5 top-1.5 z-10 flex items-center gap-1">
                                        
                                        {Boolean(imagem.principal) ? (
                                          <span className="inline-flex items-center gap-1 rounded-full bg-[rgba(250,204,21,0.92)] px-2 py-1 text-[10px] font-semibold text-[#6b4e00] shadow-sm">
                                            
                                            <StarIcon filled /> Principal
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={(event) => {
                                              event.stopPropagation();
                                              void handleSetPrincipalImage(
                                                imagem.id,
                                              );
                                            }}
                                            className="inline-flex h-7 items-center justify-center rounded-full bg-[var(--bg-panel)] px-2 text-[10px] font-semibold text-[var(--blue)] shadow-sm transition hover:bg-[var(--nc-card)]"
                                            title="Definir como principal"
                                          >
                                            
                                            <StarIcon />
                                          </button>
                                        )}
                                      </div>
                                      <img
                                        src={String(imagem.url ?? "")}
                                        alt={String(
                                          imagem.nome_original ??
                                            "Imagem do patrimonio",
                                        )}
                                        className="h-full w-full object-cover"
                                      />
                                      <button
                                        type="button"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          void handleImageDelete(imagem.id);
                                        }}
                                        className="absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-panel)] text-[var(--rose)] shadow-sm transition hover:bg-[var(--nc-card)]"
                                        aria-label="Remover imagem"
                                        title="Remover imagem"
                                      >
                                        
                                        <TrashIcon />
                                      </button>
                                    </div>
                                    <div className="px-2.5 py-2">
                                      
                                      <p className="truncate text-[11px] font-medium text-[var(--ink)]">
                                        {String(
                                          imagem.nome_original ?? "Imagem",
                                        )}
                                      </p>
                                      <div className="mt-1 flex items-center justify-between gap-2">
                                        
                                        <p className="text-[10px] text-[var(--muted)]">
                                          Clique para visualizar
                                        </p>
                                        <div className="flex items-center gap-1">
                                          
                                          <button
                                            type="button"
                                            onClick={(event) => {
                                              event.stopPropagation();
                                              void handleMoveImage(
                                                imagem.id,
                                                "previous",
                                              );
                                            }}
                                            className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--nc-card)] text-[var(--ink)] transition hover:border-[var(--blue)] hover:text-[var(--blue)]"
                                            title="Mover para a esquerda"
                                          >
                                            
                                            <span className="text-xs leading-none">←</span>
                                          </button>
                                          <button
                                            type="button"
                                            onClick={(event) => {
                                              event.stopPropagation();
                                              void handleMoveImage(
                                                imagem.id,
                                                "next",
                                              );
                                            }}
                                            className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--nc-card)] text-[var(--ink)] transition hover:border-[var(--blue)] hover:text-[var(--blue)]"
                                            title="Mover para a direita"
                                          >
                                            
                                            <span className="text-xs leading-none">→</span>
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                                {pendingImages.map((imagem) => (
                                  <div
                                    key={imagem.id}
                                    className="group overflow-hidden rounded-[16px] border border-dashed border-[rgba(37,99,235,0.22)] bg-[var(--nc-surface-elevated)] cursor-pointer"
                                    onClick={() =>
                                      openAssetPreview({
                                        type: "image",
                                        url: imagem.previewUrl,
                                        name: imagem.name,
                                        mimeType: imagem.file.type,
                                      })
                                    }
                                    title="Visualizar imagem"
                                  >
                                    
                                    <div className="relative aspect-square bg-[var(--nc-surface-interactive)]">
                                      
                                      <div className="absolute left-1.5 top-1.5 z-10">
                                        
                                        <span className="inline-flex items-center rounded-full bg-[rgba(37,99,235,0.92)] px-2 py-1 text-[10px] font-semibold text-white shadow-sm">
                                          
                                          Pendente
                                        </span>
                                      </div>
                                      <img
                                        src={imagem.previewUrl}
                                        alt={imagem.name}
                                        className="h-full w-full object-cover opacity-95"
                                      />
                                      <button
                                        type="button"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          void handleImageDelete(imagem.id);
                                        }}
                                        className="absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-panel)] text-[var(--rose)] shadow-sm transition hover:bg-[var(--nc-card)]"
                                        aria-label="Remover imagem"
                                        title="Remover imagem"
                                      >
                                        
                                        <TrashIcon />
                                      </button>
                                    </div>
                                    <div className="px-2.5 py-2">
                                      
                                      <p className="truncate text-[11px] font-medium text-[var(--ink)]">
                                        {imagem.name}
                                      </p>
                                      <p className="mt-1 text-[10px] text-[var(--muted)]">
                                        Aguardando conclusao do cadastro
                                      </p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="rounded-[16px] border border-dashed border-[var(--line)] bg-[var(--nc-surface-elevated)] px-4 py-5 text-sm text-[var(--muted)]">
                                
                                Nenhuma imagem selecionada.
                              </div>
                            )}
                          </div>
                        </section>
                        <section className="rounded-[18px] border border-[var(--line)] bg-[var(--nc-card)] p-3.5">
                          
                          <div className="flex items-start justify-between gap-3 max-md:flex-col">
                            
                            <div>
                              
                              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                                Nota fiscal ou termo de doação
                              </p>
                              <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                                
                                PDF, XML ou foto do documento.
                              </p>
                            </div>
                            <div className="relative">
                              
                              <input
                                id={documentInputId}
                                type="file"
                                accept=".pdf,.xml,.jpg,.jpeg,.png,application/pdf,text/xml,application/xml,image/jpeg,image/png"
                                multiple
                                className="hidden"
                                onChange={handleDocumentUpload}
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  setDocumentTypeMenuOpen((current) => !current)
                                }
                                className={`shrink-0 whitespace-nowrap inline-flex h-9 items-center justify-center rounded-full px-3 text-xs font-semibold transition ${uploadingDocuments ? "bg-[#dbe3f1] text-[var(--muted)]" : "border border-[var(--line)] bg-[var(--nc-card)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]"}`}
                                disabled={uploadingDocuments}
                              >
                                
                                {uploadingDocuments
                                  ? "Enviando..."
                                  : "Anexar documento"}
                              </button>
                              {documentTypeMenuOpen && !uploadingDocuments ? (
                                <div className="absolute right-0 top-11 z-20 min-w-[170px] overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--nc-card)] p-1 shadow-[0_14px_36px_rgba(15,23,42,0.12)]">
                                  
                                  {documentTypeOptions.map((option) => (
                                    <button
                                      key={option.value}
                                      type="button"
                                      onClick={() =>
                                        handleDocumentTypeSelect(option.value)
                                      }
                                      className={`flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-left text-[12px] font-medium transition ${uploadDocumentType === option.value ? "bg-[rgba(37,99,235,0.08)] text-[var(--blue)]" : "text-[var(--ink)] hover:bg-[var(--nc-surface-elevated)]"}`}
                                    >
                                      
                                      <span>{option.label}</span>
                                      {uploadDocumentType === option.value ? (
                                        <span className="text-[10px] font-semibold">
                                          Atual
                                        </span>
                                      ) : null}
                                    </button>
                                  ))}
                                </div>
                              ) : null}
                            </div>
                          </div>
                          <div className="mt-2.5">
                            
                            {selectedDocuments.length > 0 ||
                            pendingDocuments.length > 0 ? (
                              <div className="grid grid-cols-1 gap-2.5 xl:grid-cols-2">
                                
                                {selectedDocuments.map((documento, index) => (
                                  <div
                                    key={String(
                                      documento.id ??
                                        documento.url ??
                                        `${selectedRecord?.id}-doc-${index}`,
                                    )}
                                    className="group overflow-hidden rounded-[16px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] cursor-pointer"
                                    onClick={() =>
                                      openAssetPreview({
                                        type: "document",
                                        url: String(documento.url ?? ""),
                                        name: String(
                                          documento.nome_original ??
                                            "Documento fiscal",
                                        ),
                                        mimeType: String(
                                          documento.mime_type ?? "",
                                        ),
                                      })
                                    }
                                    title="Visualizar documento"
                                  >
                                    
                                    <div className="relative aspect-[4/3] overflow-hidden bg-[var(--nc-surface-interactive)]">
                                      
                                      {String(
                                        documento.mime_type ?? "",
                                      ).includes("xml") ? (
                                        <div className="flex h-full flex-col items-start justify-between bg-[linear-gradient(180deg,#f8fafc_0%,#eef2ff_100%)] p-4">
                                          
                                          <span className="rounded-full bg-[rgba(37,99,235,0.12)] px-2.5 py-1 text-[10px] font-semibold text-[var(--blue)]">
                                            
                                            XML
                                          </span>
                                          <div>
                                            
                                            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                                              Documento fiscal eletrônico
                                            </p>
                                            <p className="mt-2 text-sm font-semibold text-[var(--ink)]">
                                              NF-e em XML
                                            </p>
                                          </div>
                                        </div>
                                      ) : (
                                        <iframe
                                          src={getDocumentPreviewUrl(
                                            String(documento.url ?? ""),
                                          )}
                                          title={String(
                                            documento.nome_original ??
                                              "Documento fiscal",
                                          )}
                                          className="h-full w-full border-0 bg-[var(--nc-card)] pointer-events-none"
                                        />
                                      )}
                                      <div className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-[var(--bg-panel)] px-2.5 py-1 text-[10px] font-semibold text-[var(--blue)] shadow-sm">
                                        
                                        {getDocumentTypeLabel(
                                          documento.tipo_documento,
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          void handleDocumentDelete(
                                            documento.id,
                                          );
                                        }}
                                        className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-panel)] text-[var(--rose)] shadow-sm transition hover:bg-[var(--nc-card)]"
                                        aria-label="Remover documento"
                                        title="Remover documento"
                                      >
                                        
                                        <TrashIcon />
                                      </button>
                                    </div>
                                    <div className="px-3 py-2.5">
                                      
                                      <p className="truncate text-[11px] font-semibold text-[var(--ink)]">
                                        
                                        {String(
                                          documento.nome_original ??
                                            "Documento fiscal",
                                        )}
                                      </p>
                                      <div className="mt-1 flex items-center justify-between gap-2">
                                        
                                        <p className="text-[10px] text-[var(--muted)]">
                                          
                                          {formatFileSize(
                                            documento.tamanho_bytes,
                                          )}
                                          | Clique para visualizar
                                        </p>
                                        <select
                                          value={String(
                                            documento.tipo_documento ?? "DANFE",
                                          )}
                                          onClick={(event) =>
                                            event.stopPropagation()
                                          }
                                          onChange={(event) =>
                                            void handleDocumentTypeChange(
                                              documento.id,
                                              event.target.value,
                                            )
                                          }
                                          className="h-7 rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-2.5 text-[10px] font-semibold text-[var(--ink)] outline-none"
                                        >
                                          
                                          {documentTypeOptions.map((option) => (
                                            <option
                                              key={option.value}
                                              value={option.value}
                                            >
                                              
                                              {option.label}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                                {pendingDocuments.map((documento) => (
                                  <div
                                    key={documento.id}
                                    className="group overflow-hidden rounded-[16px] border border-dashed border-[rgba(37,99,235,0.22)] bg-[var(--nc-surface-elevated)] cursor-pointer"
                                    onClick={() =>
                                      openAssetPreview({
                                        type: "document",
                                        url: documento.previewUrl,
                                        name: documento.name,
                                        mimeType: documento.mimeType,
                                      })
                                    }
                                    title="Visualizar documento"
                                  >
                                    
                                    <div className="relative aspect-[4/3] overflow-hidden bg-[var(--nc-surface-interactive)]">
                                      
                                      {documento.mimeType.includes("xml") ||
                                      documento.name
                                        .toLowerCase()
                                        .endsWith(".xml") ? (
                                        <div className="flex h-full flex-col items-start justify-between bg-[linear-gradient(180deg,#f8fafc_0%,#eef2ff_100%)] p-4">
                                          
                                          <span className="rounded-full bg-[rgba(37,99,235,0.12)] px-2.5 py-1 text-[10px] font-semibold text-[var(--blue)]">
                                            
                                            XML
                                          </span>
                                          <div>
                                            
                                            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                                              Documento pendente
                                            </p>
                                            <p className="mt-2 text-sm font-semibold text-[var(--ink)]">
                                              NF em fila de envio
                                            </p>
                                          </div>
                                        </div>
                                      ) : (
                                        <iframe
                                          src={getDocumentPreviewUrl(
                                            documento.previewUrl,
                                          )}
                                          title={documento.name}
                                          className="h-full w-full border-0 bg-[var(--nc-card)] pointer-events-none"
                                        />
                                      )}
                                      <div className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-[var(--bg-panel)] px-2.5 py-1 text-[10px] font-semibold text-[var(--blue)] shadow-sm">
                                        
                                        {getDocumentTypeLabel(
                                          documento.tipoDocumento,
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          void handleDocumentDelete(
                                            documento.id,
                                          );
                                        }}
                                        className="absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--bg-panel)] text-[var(--rose)] shadow-sm transition hover:bg-[var(--nc-card)]"
                                        aria-label="Remover documento"
                                        title="Remover documento"
                                      >
                                        
                                        <TrashIcon />
                                      </button>
                                    </div>
                                    <div className="px-3 py-2.5">
                                      
                                      <p className="truncate text-[11px] font-semibold text-[var(--ink)]">
                                        {documento.name}
                                      </p>
                                      <div className="mt-1 flex items-center justify-between gap-2">
                                        
                                        <p className="text-[10px] text-[var(--muted)]">
                                          Pendente |
                                          {formatFileSize(documento.file.size)}
                                        </p>
                                        <select
                                          value={documento.tipoDocumento}
                                          onClick={(event) =>
                                            event.stopPropagation()
                                          }
                                          onChange={(event) =>
                                            void handleDocumentTypeChange(
                                              documento.id,
                                              event.target.value,
                                            )
                                          }
                                          className="h-7 rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-2.5 text-[10px] font-semibold text-[var(--ink)] outline-none"
                                        >
                                          
                                          {documentTypeOptions.map((option) => (
                                            <option
                                              key={option.value}
                                              value={option.value}
                                            >
                                              
                                              {option.label}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="rounded-[16px] border border-dashed border-[var(--line)] bg-[var(--nc-surface-elevated)] px-4 py-5 text-sm text-[var(--muted)]">
                                
                                Nenhum documento selecionado.
                              </div>
                            )}
                          </div>
                        </section>
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {isTransferenciasBensModule ? (
                          <section className="rounded-[16px] border border-[var(--line)] bg-[var(--nc-card)] px-3 py-2.5">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">
                              Contexto do bem para transferência
                            </p>
                            {transferenciaBemSelecionado ? (
                              <div className="mt-2.5 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                                <div className="rounded-[12px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] px-2.5 py-2">
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                                    Responsável atual
                                  </p>
                                  <p className="mt-1 text-[13px] font-semibold text-[var(--ink)]">
                                    {transferenciaBemSelecionado.responsavel_id
                                      ? getLookupLabel(
                                          "responsaveis",
                                          transferenciaBemSelecionado.responsavel_id,
                                        )
                                      : "Sem responsavel"}
                                  </p>
                                </div>
                                <div className="rounded-[12px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] px-2.5 py-2">
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                                    Unidade atual
                                  </p>
                                  <p className="mt-1 text-[13px] font-semibold text-[var(--ink)]">
                                    {getLookupLabel(
                                      "unidades",
                                      transferenciaBemSelecionado.unidade_administrativa_id,
                                    )}
                                  </p>
                                </div>
                                <div className="rounded-[12px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] px-2.5 py-2">
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                                    Departamento atual
                                  </p>
                                  <p className="mt-1 text-[13px] font-semibold text-[var(--ink)]">
                                    {getLookupLabel(
                                      "departamentos",
                                      transferenciaBemSelecionado.departamento_id,
                                    )}
                                  </p>
                                </div>
                                <div className="rounded-[12px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] px-2.5 py-2">
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--muted)]">
                                    Local atual
                                  </p>
                                  <p className="mt-1 text-[13px] font-semibold text-[var(--ink)]">
                                    {getLookupLabel(
                                      "locais",
                                      transferenciaBemSelecionado.local_id,
                                    )}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <p className="mt-2 text-[12px] text-[var(--muted)]">
                                Selecione um bem patrimonial para visualizar o responsável e a estrutura atual antes da transferência.
                              </p>
                            )}
                          </section>
                        ) : null}
                        <div className={`grid gap-2.5 ${stepFormGridClassName} ${isResponsaveisModule ? "grid-flow-row-dense" : ""}`}>
                        
                        {visibleFields.map((field) => {
                          const disabled =
                            isReadOnly ||
                            field.readOnly ||
                            field.disabled?.(form);
                          const commonClassName = "admin-input";
                          const fieldError =
                            responsavelFieldErrors[field.name] ?? null;
                          const inputClassName = fieldError
                            ? `${commonClassName} border-[var(--rose)]`
                            : commonClassName;
                          const isDataFimField =
                            isResponsabilidadeBensModule &&
                            field.name === "data_fim";
                          const inputDisabled =
                            disabled ||
                            (isDataFimField &&
                              dataFimIndeterminada &&
                              !isReadOnly);
                          if (field.type === "textarea") {
                            return (
                              <label
                                key={field.name}
                                className={`admin-field ${useInlineSummary ? "sm:col-span-2 xl:col-span-3" : "md:col-span-2"}`}
                              >
                                
                                {field.label}
                                <textarea
                                  value={form[field.name] ?? ""}
                                  onChange={(event) =>
                                    updateField(field, event.target.value)
                                  }
                                  disabled={disabled}
                                  rows={
                                    field.rows ?? (useInlineSummary ? 2 : 4)
                                  }
                                  placeholder={field.placeholder}
                                  className="admin-textarea"
                                />
                              </label>
                            );
                          }
                          if (field.type === "checkbox-group") {
                            const checkboxOptions = field.options ?? [];
                            const currentSelection = parseCheckboxGroupValues(
                              form[field.name] ?? "",
                              checkboxOptions,
                            );
                            return (
                              <label key={field.name} className="admin-field">
                                {field.label}
                                <div className="mt-0.5 flex flex-wrap items-center gap-4 rounded-[14px] border border-[var(--line)] bg-[var(--nc-card)] px-3 py-2.5">
                                  {checkboxOptions.map((option) => {
                                    const checked = currentSelection.has(option.value);
                                    return (
                                      <label
                                        key={`${field.name}-${option.value}`}
                                        className="inline-flex items-center gap-2 text-[13px] font-medium text-[var(--ink)]"
                                      >
                                        <input
                                          type="checkbox"
                                          checked={checked}
                                          onChange={(event) => {
                                            const nextSelection = new Set(currentSelection);
                                            if (event.target.checked) {
                                              if (option.value === "BI_VOLTS") {
                                                nextSelection.clear();
                                                nextSelection.add("BI_VOLTS");
                                              } else {
                                                nextSelection.delete("BI_VOLTS");
                                                nextSelection.add(option.value);
                                              }
                                            } else {
                                              nextSelection.delete(option.value);
                                            }
                                            updateField(
                                              field,
                                              serializeCheckboxGroupValues(nextSelection, checkboxOptions),
                                            );
                                          }}
                                          disabled={disabled}
                                          className="h-4 w-4 rounded border border-[var(--line)]"
                                        />
                                        <span>{option.label}</span>
                                      </label>
                                    );
                                  })}
                                </div>
                                {fieldError ? (
                                  <span className="mt-1 block text-[11px] font-medium text-[var(--rose)]">
                                    {fieldError}
                                  </span>
                                ) : null}
                              </label>
                            );
                          }
                          if (field.type === "select") {
                            const lookupOptions = field.lookupKey
                              ? (lookups[field.lookupKey] ?? [])
                                  .filter((option) =>
                                    // O valor atual aparece mesmo fora do filtro (pessoa de outro setor).
                                    String(option.id ?? "") === form[field.name] ||
                                    (field.filterOption
                                      ? field.filterOption(option, form, lookups)
                                      : true),
                                  )
                                  .map((option) => {
                                    const lookup = config.lookups?.find(
                                      (entry) => entry.key === field.lookupKey,
                                    );
                                    const lookupValueKey = field.lookupValueKey;
                                    const rawValue = lookupValueKey
                                      ? option[lookupValueKey]
                                      : (option.id ?? "");
                                    return {
                                      value: String(rawValue ?? ""),
                                      label: lookup
                                        ? lookup.label(option)
                                        : String(option.id ?? ""),
                                    };
                                  })
                              : [];
                            const rawOptions =
                              lookupOptions.length > 0
                                ? lookupOptions
                                : (field.options ?? []);
                            const optionMap = new Map<
                              string,
                              { value: string; label: string }
                            >();
                            for (const option of rawOptions) {
                              const normalizedKey = `${normalizeSelectText(option.label)}::${normalizeSelectText(option.value)}`;
                              if (!optionMap.has(normalizedKey)) {
                                optionMap.set(normalizedKey, option);
                              }
                            }
                            const options = Array.from(optionMap.values());
                            // Na edicao, a plaqueta do proprio bem ja esta vinculada e
                            // nao vem na lista de disponiveis: sem isto o campo ficava vazio.
                            const valorAtual = form[field.name] ?? "";
                            if (
                              field.lookupValueKey &&
                              modalMode !== "create" &&
                              valorAtual !== "" &&
                              !options.some((option) => option.value === valorAtual)
                            ) {
                              options.unshift({ value: valorAtual, label: valorAtual });
                            }
                            const listaVazia =
                              !disabled &&
                              options.length === 0 &&
                              field.lookupKey &&
                              lookups[field.lookupKey] !== undefined &&
                              !lookupsComFalha.current.has(field.lookupKey)
                                ? LISTAS_DA_ESTRUTURA[field.lookupKey]
                                : undefined;
                            return (
                              <label key={field.name} className="admin-field">
                                
                                {field.label}
                                <select
                                  value={form[field.name] ?? ""}
                                  onChange={(event) =>
                                    updateField(field, event.target.value)
                                  }
                                  disabled={disabled}
                                  className={commonClassName}
                                >
                                  
                                  <option value="">
                                    {field.placeholder ?? "Selecione"}
                                  </option>
                                  {options.map((option) => (
                                    <option
                                      key={`${field.name}-${option.value}`}
                                      value={option.value}
                                    >
                                      
                                      {option.label}
                                    </option>
                                  ))}
                                </select>
                                {listaVazia ? (
                                  <span className="mt-1 block text-[12px] leading-5 text-[var(--muted)]">
                                    {listaVazia.aviso}{" "}
                                    {listaVazia.href ? (
                                      <Link
                                        href={listaVazia.href}
                                        className="font-semibold text-[var(--accent-deep)] underline underline-offset-2"
                                      >
                                        {listaVazia.acao}
                                      </Link>
                                    ) : null}
                                  </span>
                                ) : null}
                                {field.helpText ? (
                                  <span className="mt-1 block text-[11px] leading-4 text-[var(--muted)]">
                                    {field.helpText}
                                  </span>
                                ) : null}
                                {field.lookupKey === "responsaveis" && !disabled && podeCadastrarPessoa ? (
                                  <button type="button" onClick={() => abrirBuscaPessoa(field)} className="mt-2 inline-flex h-9 w-fit items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-3.5 text-[12px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent-deep)] disabled:opacity-60">
                                    Buscar no NWB System
                                  </button>
                                ) : null}
                                {(field.lookupKey === "plaquetas_disponiveis" ||
                                  field.lookupKey === "bens") &&
                                !disabled ? (
                                  <button
                                    type="button"
                                    onClick={() => setLeitor({ campo: field, opcoes: options })}
                                    className="mt-2 inline-flex h-9 w-fit items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-3.5 text-[12px] font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent-deep)]"
                                  >
                                    <svg
                                      aria-hidden="true"
                                      className="h-4 w-4"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="1.8"
                                    >
                                      <path d="M3 8V6a2 2 0 0 1 2-2h2M17 4h2a2 2 0 0 1 2 2v2M21 16v2a2 2 0 0 1-2 2h-2M7 20H5a2 2 0 0 1-2-2v-2" />
                                      <path d="M7 9v6M10 9v6M13 9v6M17 9v6" />
                                    </svg>
                                    Ler etiqueta com a câmera
                                  </button>
                                ) : null}
                              </label>
                            );
                          }
                          const buscaNoNome =
                            isResponsaveisModule &&
                            modalMode === "create" &&
                            field.name === "nome";
                          return (
                            <Fragment key={field.name}>
                            <label className="admin-field">
                              
                              {field.label}
                              {field.type === "money" ? (
                                <CampoValor
                                  value={form[field.name] ?? ""}
                                  onChange={(valor) => updateField(field, valor)}
                                  simbolo={field.simbolo?.(form)}
                                  casas={field.casas}
                                  disabled={inputDisabled}
                                  placeholder={field.placeholder}
                                />
                              ) : (
                              <input
                                type={field.type}
                                value={form[field.name] ?? ""}
                                onChange={(event) => {
                                  if (isDataFimField && dataFimIndeterminada) {
                                    setDataFimIndeterminada(false);
                                  }
                                  updateField(field, event.target.value);
                                }}
                                disabled={inputDisabled}
                                placeholder={getFieldPlaceholder(field)}
                                className={inputClassName}
                              />
                              )}
                              {buscaNoNome ? (
                                <span className="mt-1 block text-[12px] leading-5 text-[var(--muted)]">
                                  {form.departamento_id
                                    ? "Digite nome, sobrenome, telefone, e-mail ou CPF e escolha a pessoa na lista."
                                    : "Escolha a filial e o departamento para buscar no NWB System."}
                                </span>
                              ) : null}
                              {field.helpText ? (
                                <span className="mt-1 block text-[11px] leading-4 text-[var(--muted)]">
                                  {field.helpText}
                                </span>
                              ) : null}
                              {isDataFimField ? (
                                <label className="mt-2 inline-flex items-center gap-2 text-[12px] font-medium text-[var(--muted)]">
                                  <input
                                    type="checkbox"
                                    checked={dataFimIndeterminada}
                                    onChange={(event) => {
                                      const checked = event.target.checked;
                                      setDataFimIndeterminada(checked);
                                      if (checked) {
                                        updateField(field, "");
                                      }
                                    }}
                                    disabled={isReadOnly}
                                    className="h-4 w-4 rounded border border-[var(--line)]"
                                  />
                                  Data indeterminada (em aberto)
                                </label>
                              ) : null}
                              {fieldError ? (
                                <span className="mt-1 block text-[11px] font-medium text-[var(--rose)]">
                                  {fieldError}
                                </span>
                              ) : null}
                            </label>
                            {buscaNoNome && form.departamento_id && (form.nome ?? "").trim().length >= 3 ? (
                              <div className="col-span-full rounded-[16px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] p-3">
                                <PessoasDoNwbSystem
                                  termo={form.nome}
                                  filialId={form.filial_id}
                                  departamentoId={form.departamento_id}
                                  onEscolher={pessoaEscolhida}
                                />
                              </div>
                            ) : null}
                            </Fragment>
                          );
                        })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
            <div className="sticky bottom-0 mt-2.5 -mx-3 border-t border-[var(--line)] bg-[var(--bg-panel)] px-3 pt-2.5 pb-1 backdrop-blur md:-mx-3.5 md:px-3.5">
              
              <div className="flex gap-2 sm:items-center sm:justify-between">
                
                <div className="flex items-center gap-3 max-md:flex-1 max-md:empty:hidden">
                  
                  {hasSteps && activeStepIndex > 0 ? (
                    <button
                      type="button"
                      onClick={goToPreviousStep}
                      className="admin-btn-secondary"
                    >
                      
                      Etapa anterior
                    </button>
                  ) : null}
                </div>
                <div className="flex items-center justify-end gap-3 max-md:flex-1">
                  
                  <button
                    type="button"
                    onClick={requestPrimaryAction}
                    className="max-md:w-full inline-flex h-9 min-w-[128px] items-center justify-center rounded-full bg-[var(--accent)] px-4 text-[13px] font-semibold text-white transition hover:opacity-90"
                  >
                    
                    {isReadOnly
                      ? hasSteps && activeStepIndex < modalSteps.length - 1
                        ? "Próxima etapa"
                        : "Fechar"
                      : isAssetAttachmentsStep
                        ? "Concluir"
                        : hasSteps && activeStepIndex < modalSteps.length - 1
                          ? "Continuar"
                          : modalMode === "edit"
                            ? "Salvar alterações"
                            : "Salvar cadastro"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
      <SystemConfirmDialog
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title ?? ""}
        description={confirmDialog?.description ?? ""}
        confirmLabel={confirmDialog?.confirmLabel}
        tone={confirmDialog?.tone}
        busy={confirmBusy}
        onCancel={() => !confirmBusy && setConfirmDialog(null)}
        onConfirm={() => void handleConfirmAction()}
      />
      {assetPreview ? (
        <div className="admin-dialog-overlay">
          
          <div className="panel-surface w-[min(94vw,980px)] overflow-hidden rounded-[24px] p-3 md:p-3.5 shadow-[0_22px_64px_rgba(15,23,42,0.22)]">
            
            <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-3">
              
              <div className="min-w-0">
                
                <p className="admin-modal-kicker">
                  
                  {assetPreview.type === "image"
                    ? "Imagem do patrimonio"
                    : "Documento fiscal"}
                </p>
                <h3 className="admin-modal-title truncate">
                  {assetPreview.name}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                
                <a
                  href={assetPreview.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-4 text-sm font-semibold text-[var(--ink)] transition hover:border-[var(--blue)] hover:text-[var(--blue)]"
                >
                  
                  Abrir em nova guia
                </a>
                <button
                  type="button"
                  onClick={closeAssetPreview}
                  className="inline-flex h-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-4 text-sm font-semibold text-[var(--ink)] transition hover:border-[var(--accent)] hover:text-[var(--accent)]"
                >
                  
                  Fechar
                </button>
              </div>
            </div>
            <div className="mt-3 rounded-[18px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] px-3 py-3">
              
              <p className="text-[12px] leading-5 text-[var(--muted)]">
                
                {assetPreview.type === "image"
                  ? "Visualização ampliada da imagem anexada ao patrimonio."
                  : "Visualização do documento fiscal vinculado ao bem."}
              </p>
            </div>
            <div className="mt-3 flex min-h-[60vh] items-center justify-center rounded-[20px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] p-3">
              
              {assetPreview.type === "image" ? (
                <img
                  src={assetPreview.url}
                  alt={assetPreview.name}
                  className="max-h-[68vh] w-auto max-w-full rounded-[16px] object-contain"
                />
              ) : canRenderDocumentInline(assetPreview) ? (
                <iframe
                  src={getDocumentPreviewUrl(assetPreview.url)}
                  title={assetPreview.name}
                  className="h-[68vh] w-full rounded-[16px] border-0 bg-[var(--nc-card)]"
                />
              ) : (
                <div className="rounded-[18px] border border-dashed border-[var(--line)] bg-[var(--nc-card)] px-6 py-8 text-center">
                  
                  <p className="text-sm font-semibold text-[var(--ink)]">
                    Visualização interna indisponivel
                  </p>
                  <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
                    
                    Este arquivo não pode ser exibido diretamente no painel. Use
                    a opção "Abrir em nova guia".
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}



