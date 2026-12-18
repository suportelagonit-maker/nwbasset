'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import LeitorCodigo from '@/components/LeitorCodigo';
import { handleUnauthorizedClientResponse } from '@/lib/client-auth';

type Ficha = {
  id: number;
  numero_tombo: string | null;
  numero_serie: string | null;
  nome: string | null;
  descricao: string | null;
  categoria: string | null;
  marca: string | null;
  modelo: string | null;
  status_bem: string | null;
  estado_conservacao: string | null;
  local: string | null;
  departamento: string | null;
  filial: string | null;
  responsavel: string | null;
  forma_aquisicao?: string | null;
  imagem_url: string | null;
};

/** Lê a etiqueta e mostra a ficha do bem. É o botão central do celular. */
export default function LerEtiqueta() {
  const [aberto, setAberto] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [buscando, setBuscando] = useState(false);

  // A câmera já abre: quem tocou em "Ler" quer ler.
  useEffect(() => setAberto(true), []);

  async function buscar(lido: string) {
    const valor = lido.trim();
    if (!valor) {
      return;
    }

    setBuscando(true);
    setErro(null);
    setFicha(null);

    try {
      const resposta = await fetch(`/api/admin/bens/por-etiqueta?codigo=${encodeURIComponent(valor.slice(0, 255))}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      const corpo = (await resposta.json().catch(() => null)) as { data?: Ficha; message?: string } | null;

      if (handleUnauthorizedClientResponse(resposta.status, corpo?.message)) {
        return;
      }
      if (!resposta.ok || !corpo?.data) {
        throw new Error(corpo?.message ?? 'Não foi possível consultar a etiqueta.');
      }
      setFicha(corpo.data);
    } catch (falha) {
      setErro(
        falha instanceof TypeError
          ? 'Sem conexão. Consultar o bem precisa de internet.'
          : falha instanceof Error
            ? falha.message
            : 'Não foi possível consultar a etiqueta.',
      );
    } finally {
      setBuscando(false);
    }
  }

  const linhas: Array<[string, string | null | undefined]> = ficha
    ? [
        ['Local', ficha.local],
        ['Departamento', ficha.departamento],
        ['Filial', ficha.filial],
        ['Responsável', ficha.responsavel],
        ['Categoria', ficha.categoria],
        ['Marca e modelo', [ficha.marca, ficha.modelo].filter(Boolean).join(' ')],
        ['Número de série', ficha.numero_serie],
        ['Estado', ficha.estado_conservacao],
        ['Situação', ficha.status_bem],
        ['Origem', ficha.forma_aquisicao === 'DOACAO_RECEBIDA' ? 'Doação recebida' : 'Compra'],
      ]
    : [];

  return (
    <div className="mx-auto grid w-full max-w-[640px] grid-cols-[minmax(0,1fr)] gap-4">
      <LeitorCodigo
        aberto={aberto}
        onFechar={() => setAberto(false)}
        onLer={(lido) => {
          setCodigo(lido);
          void buscar(lido);
        }}
        confirmar={false}
        titulo="Ler etiqueta"
        descricao="Aponte a câmera para o código de barras ou o QR Code da plaqueta."
      />

      <section className="panel-surface rounded-[22px] p-4">
        <h1 className="text-[1.3rem] font-semibold text-[var(--ink)]">Ler etiqueta</h1>
        <button type="button" onClick={() => setAberto(true)} className="admin-btn-primary mt-4 w-full !h-[52px] !text-[15px]">
          {ficha || erro ? 'Ler outra etiqueta' : 'Abrir a câmera'}
        </button>
        <form
          className="mt-3 flex gap-2"
          onSubmit={(evento) => {
            evento.preventDefault();
            void buscar(codigo);
          }}
        >
          <input
            type="search"
            value={codigo}
            onChange={(evento) => setCodigo(evento.target.value)}
            placeholder="Ou digite o número"
            aria-label="Número da plaqueta, tombo ou série"
            className="admin-input min-w-0 flex-1"
          />
          <button type="submit" className="admin-btn-secondary shrink-0">
            Buscar
          </button>
        </form>
        {buscando ? <p className="mt-3 text-[13px] text-[var(--muted)]">Procurando o bem…</p> : null}
        {erro ? (
          <p role="alert" className="mt-3 text-[14px] font-medium text-[var(--rose)]">
            {erro}
          </p>
        ) : null}
      </section>

      {ficha ? (
        <section className="panel-surface overflow-hidden rounded-[22px]">
          {ficha.imagem_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ficha.imagem_url} alt="" className="aspect-[4/3] w-full object-cover" />
          ) : null}
          <div className="p-4">
            <p className="text-[13px] font-semibold text-[var(--accent-deep)]">Tombo {ficha.numero_tombo ?? 'não informado'}</p>
            <h2 className="mt-1 text-[1.15rem] font-semibold leading-snug text-[var(--ink)]">{ficha.nome}</h2>
            {ficha.descricao && ficha.descricao !== ficha.nome ? (
              <p className="mt-1 whitespace-pre-line text-[13px] leading-5 text-[var(--muted)]">{ficha.descricao}</p>
            ) : null}
            <dl className="mt-4 divide-y divide-[var(--line)] text-[14px]">
              {linhas
                .filter(([, valor]) => valor)
                .map(([rotulo, valor]) => (
                  <div key={rotulo} className="flex justify-between gap-4 py-2.5">
                    <dt className="text-[var(--muted)]">{rotulo}</dt>
                    <dd className="text-right font-medium text-[var(--ink)]">{valor}</dd>
                  </div>
                ))}
            </dl>
            <Link href="/dashboard/modulos/inventarios" prefetch={false} className="admin-btn-secondary mt-4 w-full">
              Contar em um inventário
            </Link>
          </div>
        </section>
      ) : null}
    </div>
  );
}
