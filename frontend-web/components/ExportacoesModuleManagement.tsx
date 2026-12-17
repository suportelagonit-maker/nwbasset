'use client';

const exportacoes = [
  {
    label: 'Bens por local - PDF',
    path: '/api/exportacoes/bens-por-local/pdf',
    format: 'PDF',
  },
  {
    label: 'Bens por local - Excel',
    path: '/api/exportacoes/bens-por-local/excel',
    format: 'XLSX',
  },
  {
    label: 'Bens por local - CSV',
    path: '/api/exportacoes/bens-por-local/csv',
    format: 'CSV',
  },
  {
    label: 'Bens por responsável - PDF',
    path: '/api/exportacoes/bens-por-responsavel/pdf',
    format: 'PDF',
  },
  {
    label: 'Depreciação - PDF',
    path: '/api/exportacoes/depreciacao/pdf',
    format: 'PDF',
  },
  {
    label: 'Inventário - PDF',
    path: '/api/exportacoes/inventario/pdf',
    format: 'PDF',
  },
  {
    label: 'Divergências - PDF',
    path: '/api/exportacoes/divergencias/pdf',
    format: 'PDF',
  },
];

export default function ExportacoesModuleManagement(_: { empresaId: number | null }) {
  return (
    <section className="panel-surface rounded-[22px] p-4 md:rounded-[28px] md:p-6">
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">Exportações</p>
        <h2 className="mt-1.5 text-[1.65rem] font-semibold tracking-[-0.045em] text-[var(--ink)]">Central de exportação patrimonial</h2>
        <p className="mt-2.5 max-w-3xl text-[13px] leading-6 text-[var(--muted)]">
          Baixe as listas da empresa ativa em PDF, Excel ou CSV.
        </p>
      </div>

      <div className="mt-4 grid gap-2 md:mt-6 md:gap-5 md:grid-cols-2 xl:grid-cols-3">
        {exportacoes.map((item) => (
          <article key={item.path} className="flex items-center justify-between gap-3 rounded-[18px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] px-4 py-2.5 md:block md:rounded-[24px] md:p-4.5">
            <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)] max-md:hidden">{item.format}</p>
            <h3 className="md:mt-1.5 text-[15px] font-semibold text-[var(--ink)]">{item.label}</h3>

            <a
              href={item.path}
              className="inline-flex h-10 shrink-0 md:mt-4 items-center justify-center rounded-full bg-[var(--accent)] px-4.5 text-[13px] font-semibold text-white transition hover:opacity-90"
            >
              Baixar<span className="max-md:sr-only">&nbsp;arquivo</span>
            </a>
          </article>
        ))}
      </div>
    </section>
  );
}



