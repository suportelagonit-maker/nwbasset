'use client';

import { useEffect, useMemo, useState } from 'react';

import { useEscapeToClose } from '@/hooks/use-escape-to-close';

type Perfil = { empresa_id: number; empresa: string; perfil: string };
type Liberado = { sub: string; nome: string; email: string; super_admin: boolean; perfis: Perfil[] };
type Empresa = { id: number; nome_fantasia: string };

const PERFIS = [
  { valor: 'GESTOR_PATRIMONIAL', nome: 'Gestor patrimonial', faz: 'Cadastra bens, transfere, dá baixa e abre inventário.' },
  { valor: 'OPERADOR_INVENTARIO', nome: 'Operador de inventário', faz: 'Só conta os bens no inventário.' },
  { valor: 'AUDITOR', nome: 'Auditor', faz: 'Só consulta.' },
  { valor: 'ADMIN_EMPRESA', nome: 'Admin da empresa', faz: 'Cuida de tudo na empresa, inclusive dos usuários.' },
];

const nomeDoPerfil = (valor: string) => PERFIS.find((p) => p.valor === valor)?.nome ?? valor;
const buscar = (url: string) => fetch(url, { headers: { Accept: 'application/json' }, cache: 'no-store' }).catch(() => null);

/**
 * Pessoas liberadas no portal NWB System (Gestão de Acessos). Lá se decide quem
 * entra; aqui, em qual empresa e com qual perfil. O portal abre esta tela com
 * ?pessoa=<id> logo depois de liberar alguém.
 */
export default function LiberadosPortal({ onSalvo, onErro }: { onSalvo: (texto: string) => void; onErro: (texto: string) => void }) {
  const [liberados, setLiberados] = useState<Liberado[]>([]);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [aberta, setAberta] = useState<Liberado | null>(null);
  const [empresaId, setEmpresaId] = useState('');
  const [perfil, setPerfil] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  useEscapeToClose(Boolean(aberta), () => setAberta(null));

  function escolherEmpresa(pessoa: Liberado, id: string) {
    setEmpresaId(id);
    setPerfil(pessoa.perfis.find((p) => String(p.empresa_id) === id)?.perfil ?? '');
  }

  function abrir(pessoa: Liberado, opcoes: Empresa[]) {
    setErro('');
    setAberta(pessoa);
    // Com mais de uma empresa, quem define escolhe: um padrão aqui poria a pessoa na empresa errada.
    escolherEmpresa(pessoa, opcoes.length === 1 ? String(opcoes[0].id) : '');
  }

  async function carregar() {
    const pedida = new URLSearchParams(window.location.search).get('pessoa');
    const resposta = await buscar('/api/admin/usuarios/liberados');
    const corpo = (await resposta?.json().catch(() => null)) as { data?: Liberado[]; message?: string } | null;

    if (!resposta?.ok) {
      // Sem permissão (403) o quadro só não aparece, a não ser que o pedido tenha vindo do portal.
      if (resposta?.status !== 401 && (pedida || resposta?.status !== 403)) {
        onErro(corpo?.message ?? 'Não foi possível consultar o portal.');
      }
      return;
    }

    const eu = (await (await buscar('/api/auth/me'))?.json().catch(() => null)) as { data?: { empresas?: Empresa[] } } | null;
    const opcoes = eu?.data?.empresas ?? [];
    const lista = corpo?.data ?? [];
    setEmpresas(opcoes);
    setLiberados(lista);

    if (!pedida) {
      return;
    }

    document.cookie = 'nwbasset_pessoa_portal=; path=/; max-age=0';
    window.history.replaceState(null, '', '/users');
    const pessoa = lista.find((p) => p.sub === pedida);

    if (!pessoa) {
      onErro('Essa pessoa ainda não está liberada para o NWB Asset. No portal, abra a ficha dela e toque em Dar.');
    } else if (pessoa.super_admin) {
      onSalvo(`${pessoa.nome} administra o NWB Asset e já tem acesso a tudo.`);
    } else {
      abrir(pessoa, opcoes);
    }
  }

  useEffect(() => {
    void carregar();
    // Só na abertura: as funções recebidas mudam a cada desenho da tela.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const semPerfil = useMemo(() => liberados.filter((p) => !p.super_admin && p.perfis.length === 0), [liberados]);

  async function salvar() {
    if (!aberta) {
      return;
    }

    setSalvando(true);
    setErro('');

    try {
      const resposta = await fetch('/api/admin/usuarios/liberados', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ sub: aberta.sub, empresa_destino_id: Number(empresaId), role: perfil }),
      });
      const corpo = (await resposta.json().catch(() => null)) as { message?: string } | null;

      if (!resposta.ok) {
        throw new Error(corpo?.message ?? 'Não foi possível salvar o perfil.');
      }

      const empresa = empresas.find((e) => String(e.id) === empresaId)?.nome_fantasia ?? '';
      onSalvo(`${aberta.nome}: ${nomeDoPerfil(perfil)} em ${empresa}.`);
      setAberta(null);
      void carregar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível salvar o perfil.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      {semPerfil.length > 0 ? (
        <section aria-labelledby="sem-perfil" className="panel-surface mb-4 rounded-[28px] p-5">
          <h2 id="sem-perfil" className="text-lg font-semibold text-[var(--ink)]">
            Liberados no portal, sem perfil ({semPerfil.length})
          </h2>
          <p className="mt-1 text-sm text-[var(--muted)]">Escolha a empresa e o que cada pessoa vai fazer no NWB Asset.</p>
          <ul className="mt-3 divide-y divide-[var(--line)]">
            {semPerfil.map((pessoa) => (
              <li key={pessoa.sub} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-semibold text-[var(--ink)]">{pessoa.nome}</p>
                  <p className="truncate text-xs text-[var(--muted)]">{pessoa.email}</p>
                </div>
                <button type="button" className="admin-btn-primary" onClick={() => abrir(pessoa, empresas)}>
                  Definir perfil
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {aberta ? (
        <div className="admin-modal-overlay">
          <div role="dialog" aria-modal="true" aria-labelledby="perfil-titulo" className="panel-surface admin-modal-shell w-full max-w-lg rounded-[24px] p-5">
            <h3 id="perfil-titulo" className="admin-modal-title">Perfil de {aberta.nome}</h3>
            <p className="admin-modal-copy">{aberta.email}</p>

            <div className="admin-modal-content mt-4 space-y-4">
              {aberta.perfis.length > 0 ? (
                <p className="text-sm text-[var(--muted)]">
                  Hoje: {aberta.perfis.map((p) => `${nomeDoPerfil(p.perfil)} em ${p.empresa}`).join('; ')}.
                </p>
              ) : null}

              <label className="admin-field">
                <span className="admin-label">Empresa</span>
                <select className="admin-select" value={empresaId} onChange={(e) => escolherEmpresa(aberta, e.target.value)}>
                  <option value="">Escolha a empresa</option>
                  {empresas.map((empresa) => (
                    <option key={empresa.id} value={empresa.id}>{empresa.nome_fantasia}</option>
                  ))}
                </select>
              </label>

              <fieldset className="space-y-2">
                <legend className="admin-label mb-2">Perfil</legend>
                {PERFIS.map((opcao) => (
                  <label key={opcao.valor} className="flex cursor-pointer items-start gap-3 rounded-[16px] border border-[var(--line)] px-3 py-3 text-sm">
                    <input type="radio" name="perfil-liberado" className="mt-1" checked={perfil === opcao.valor} onChange={() => setPerfil(opcao.valor)} />
                    <span>
                      <span className="block font-semibold text-[var(--ink)]">{opcao.nome}</span>
                      <span className="block text-xs text-[var(--muted)]">{opcao.faz}</span>
                    </span>
                  </label>
                ))}
              </fieldset>

              {erro ? <p role="alert" className="text-sm text-[var(--rose)]">{erro}</p> : null}
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button type="button" className="admin-btn-secondary" onClick={() => setAberta(null)}>Cancelar</button>
              <button type="button" className="admin-btn-primary" disabled={salvando || !empresaId || !perfil} onClick={() => void salvar()}>
                {salvando ? 'Salvando...' : 'Salvar perfil'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
