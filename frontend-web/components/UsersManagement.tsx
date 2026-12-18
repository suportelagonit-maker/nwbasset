'use client';

import { BotaoPermitido } from '@/components/Permissoes';
import { useEffect, useMemo, useState } from 'react';

import { buscarTudo } from '@/lib/buscar-tudo';
import { handleUnauthorizedClientResponse } from '@/lib/client-auth';

import LiberadosPortal from './LiberadosPortal';
import SystemConfirmDialog from './SystemConfirmDialog';
import SystemFeedbackStack from './SystemFeedbackStack';
import { useEscapeToClose } from '@/hooks/use-escape-to-close';
import { AvisoRascunho, RascunhosPendentes } from '@/components/Rascunhos';
import { useRascunho } from '@/hooks/use-rascunho';
import { enviar } from '@/lib/enviar';

type UsuarioItem = {
  id: number;
  empresa_id: number | null;
  nome: string;
  email: string;
  role: string;
  role_atual: string;
  permissoes?: string[];
  ativo: boolean;
  ultimo_login_em: string | null;
  is_ultra_admin?: boolean;
  can_manage?: boolean;
};

type CatalogoGrupo = {
  grupo: string;
  itens: Array<{
    codigo: string;
    nome: string;
    descricao?: string | null;
  }>;
};

type CatalogoPayload = {
  roles: string[];
  grupos: CatalogoGrupo[];
  role_permissoes: Record<string, string[]>;
};

type ModalMode = 'create' | 'edit' | 'view' | null;

type UsuarioFormState = {
  nome: string;
  email: string;
  password: string;
  role: string;
  ativo: boolean;
  permissoes: string[];
};

type ConfirmDialogState = {
  title: string;
  description: string;
  confirmLabel?: string;
  action: () => Promise<void> | void;
};

const initialForm: UsuarioFormState = {
  nome: '',
  email: '',
  password: '',
  role: '',
  ativo: true,
  permissoes: [],
};

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
      <path d="M1.5 12s3.9-6.5 10.5-6.5S22.5 12 22.5 12 18.6 18.5 12 18.5 1.5 12 1.5 12Z" />
      <circle cx="12" cy="12" r="3.3" />
    </svg>
  );
}

function PencilIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
      <path d="m4 20 4.1-1 9.8-9.8a2.1 2.1 0 0 0-3-3L5.1 16 4 20Z" />
      <path d="m13.5 6.5 4 4" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
      <path d="M4 7h16" />
      <path d="M9 7V4.8c0-.4.4-.8.8-.8h4.4c0.4 0 .8.4.8.8V7" />
      <path d="M6.2 7 7 19.2c0 .5.4.8.8.8h8.4c.4 0 .8-.3.8-.8L17.8 7" />
      <path d="M10 11.2v4.6" />
      <path d="M14 11.2v4.6" />
    </svg>
  );
}

function roleLabel(role: string) {
  return (
    {
      SUPER_ADMIN: 'Super admin',
      ADMIN_EMPRESA: 'Admin da empresa',
      GESTOR_PATRIMONIAL: 'Gestor patrimonial',
      AUDITOR: 'Auditor',
      OPERADOR_INVENTARIO: 'Operador de inventário',
    }[role] ?? role
  );
}

function formatDate(date: string | null) {
  if (!date) {
    return 'Nunca acessou';
  }

  const parsed = new Date(date);

  if (Number.isNaN(parsed.getTime())) {
    return date;
  }

  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(parsed);
}

function uniquePermissions(permissoes: string[]) {
  return Array.from(new Set(permissoes.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

async function parsePayload(response: { json: () => Promise<unknown> }) {
  return (await response.json().catch(() => null)) as
    | {
        data?: unknown;
        message?: string;
        errors?: Record<string, string[]>;
      }
    | null;
}

const ULTRA_ADMIN_EMAIL = 'admin@nwbasset.local';

function isUltraAdmin(usuario: UsuarioItem) {
  if (typeof usuario.is_ultra_admin === 'boolean') {
    return usuario.is_ultra_admin;
  }

  return usuario.email.trim().toLowerCase() === ULTRA_ADMIN_EMAIL;
}

function canManageUsuario(usuario: UsuarioItem) {
  if (typeof usuario.can_manage === 'boolean') {
    return usuario.can_manage;
  }

  return true;
}

export default function UsersManagement() {
  const [usuarios, setUsuarios] = useState<UsuarioItem[]>([]);
  const [catalogo, setCatalogo] = useState<CatalogoPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  useEscapeToClose(Boolean(modalMode), () => resetModal());
  const [selectedUsuario, setSelectedUsuario] = useState<UsuarioItem | null>(null);
  const [form, setForm] = useState<UsuarioFormState>(initialForm);
  const [saving, setSaving] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    void Promise.all([loadUsuarios(), loadCatalogo()]);
  }, []);

  const rascunho = useRascunho({
    escopo: 'usuarios',
    alvo: modalMode === 'create' ? 'novo' : selectedUsuario?.id,
    titulo: modalMode === 'create' ? 'Novo usuário' : `Editar usuário ${selectedUsuario?.nome ?? ''}`,
    ativo: modalMode === 'create' || modalMode === 'edit',
    dados: form,
    aplicar: setForm,
    semGuardar: ['password'],
  });

  function continuarRascunho(alvo: string) {
    if (alvo === 'novo') {
      openCreateModal();
      return;
    }
    const registro = usuarios.find((item) => String(item.id) === alvo);
    if (registro) {
      openEditModal(registro);
    } else {
      setError('O usuário deste rascunho não existe mais. Você pode descartar o rascunho.');
    }
  }

  useEffect(() => {
    if (!modalMode) {
      return;
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [modalMode]);

  const permissoesSelecionadas = useMemo(() => uniquePermissions(form.permissoes), [form.permissoes]);

  async function loadUsuarios() {
    setLoading(true);
    setError(null);

    try {
      const response = await buscarTudo('/api/admin/usuarios');

      const payload = (await parsePayload(response)) as { data?: UsuarioItem[]; message?: string } | null;

      if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
        return;
      }

      if (!response.ok) {
        throw new Error(payload?.message ?? `Falha ao consultar usuários: ${response.status}`);
      }

      setUsuarios(payload?.data ?? []);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : 'Não foi possível consultar os usuários.');
    } finally {
      setLoading(false);
    }
  }

  async function loadCatalogo() {
    try {
      const response = await fetch('/api/admin/usuarios/catalogo-permissoes', {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });

      const payload = (await parsePayload(response)) as { data?: CatalogoPayload; message?: string } | null;

      if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
        return;
      }

      if (!response.ok || !payload?.data) {
        throw new Error(payload?.message ?? `Falha ao consultar catálogo de permissões: ${response.status}`);
      }

      const catalogData = payload.data;

      setCatalogo(catalogData);
      setForm((current) => {
        if (current.role || catalogData.roles.length === 0) {
          return current;
        }

        const nextRole = catalogData.roles[0];

        return {
          ...current,
          role: nextRole,
          permissoes: uniquePermissions(catalogData.role_permissoes[nextRole] ?? []),
        };
      });
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : 'Não foi possível carregar o catálogo de permissões.');
    }
  }

  function resetModal() {
    setModalMode(null);
    setSelectedUsuario(null);
    setForm({
      ...initialForm,
      role: catalogo?.roles[0] ?? '',
      permissoes: uniquePermissions(catalogo?.role_permissoes[catalogo?.roles[0] ?? ''] ?? []),
    });
  }

  function openCreateModal() {
    setError(null);
    setMessage(null);
    setSelectedUsuario(null);
    setForm({
      ...initialForm,
      role: catalogo?.roles[0] ?? '',
      permissoes: uniquePermissions(catalogo?.role_permissoes[catalogo?.roles[0] ?? ''] ?? []),
    });
    setModalMode('create');
  }

  function openViewModal(usuario: UsuarioItem) {
    setError(null);
    setMessage(null);
    setSelectedUsuario(usuario);
    setForm({
      nome: usuario.nome,
      email: usuario.email,
      password: '',
      role: usuario.role_atual ?? usuario.role,
      ativo: usuario.ativo,
      permissoes: uniquePermissions(usuario.permissoes ?? []),
    });
    setModalMode('view');
  }

  function openEditModal(usuario: UsuarioItem) {
    if (!canManageUsuario(usuario)) {
      setError('Este usuário é protegido e o seu perfil não pode alterá-lo.');
      return;
    }

    setError(null);
    setMessage(null);
    setSelectedUsuario(usuario);
    setForm({
      nome: usuario.nome,
      email: usuario.email,
      password: '',
      role: usuario.role_atual ?? usuario.role,
      ativo: usuario.ativo,
      permissoes: uniquePermissions(usuario.permissoes ?? catalogo?.role_permissoes[usuario.role_atual ?? usuario.role] ?? []),
    });
    setModalMode('edit');
  }

  function updateField<K extends keyof UsuarioFormState>(field: K, value: UsuarioFormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function updateRole(nextRole: string) {
    setForm((current) => ({
      ...current,
      role: nextRole,
      permissoes: uniquePermissions(catalogo?.role_permissoes[nextRole] ?? []),
    }));
  }

  function togglePermissao(codigo: string) {
    setForm((current) => {
      const enabled = current.permissoes.includes(codigo);

      return {
        ...current,
        permissoes: enabled
          ? current.permissoes.filter((item) => item !== codigo)
          : uniquePermissions([...current.permissoes, codigo]),
      };
    });
  }

  function permissionsPayload() {
    return uniquePermissions(form.permissoes);
  }

  async function persistUsuario() {
    const endpoint = modalMode === 'edit' && selectedUsuario ? `/api/admin/usuarios/${selectedUsuario.id}` : '/api/admin/usuarios';
    const method = modalMode === 'edit' ? 'PUT' : 'POST';
    const payload = {
      nome: form.nome,
      email: form.email,
      ...(form.password.trim() ? { password: form.password } : {}),
      role: form.role,
      ativo: form.ativo,
      permissoes: permissionsPayload(),
    };

    const response = await enviar(endpoint, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const body = await parsePayload(response);

    if (handleUnauthorizedClientResponse(response.status, body?.message)) {
      throw new Error('Sessão expirada.');
    }

    if (!response.ok) {
      const firstError = body?.errors ? Object.values(body.errors).flat().find(Boolean) : null;
      throw new Error(firstError ?? body?.message ?? 'Não foi possível salvar o usuário.');
    }
  }

  async function handleSubmit() {
    if (modalMode === 'view') {
      resetModal();
      return;
    }

    setSaving(true);
    setError(null);

    try {
      await persistUsuario();
      rascunho.limpar();
      await loadUsuarios();
      setMessage(modalMode === 'edit' ? 'Usuário atualizado com sucesso.' : 'Usuário cadastrado com sucesso.');
      resetModal();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Não foi possível salvar o usuário.');
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(usuario: UsuarioItem) {
    if (!canManageUsuario(usuario)) {
      setError('Este usuário é protegido e o seu perfil não pode inativá-lo.');
      return;
    }

    setConfirmDialog({
      title: 'Inativar usuário',
      description: `Deseja inativar o usuário ${usuario.nome}? Ele perde o acesso ao sistema na hora, em todas as empresas. Para devolver, edite o usuário e marque como ativo.`,
      confirmLabel: 'Inativar usuário',
      action: async () => {
        const response = await fetch(`/api/admin/usuarios/${usuario.id}`, {
          method: 'DELETE',
          headers: { Accept: 'application/json' },
        });

        const payload = await parsePayload(response);

        if (handleUnauthorizedClientResponse(response.status, payload?.message)) {
          return;
        }

        if (!response.ok) {
          throw new Error(payload?.message ?? 'Não foi possível inativar o usuário.');
        }

        await loadUsuarios();
        setMessage('Usuário inativado com sucesso.');
      },
    });
  }

  async function handleConfirmAction() {
    if (!confirmDialog) {
      return;
    }

    setConfirmBusy(true);
    setError(null);

    try {
      await confirmDialog.action();
      setConfirmDialog(null);
    } catch (confirmError) {
      setError(confirmError instanceof Error ? confirmError.message : 'Não foi possível concluir a operação.');
    } finally {
      setConfirmBusy(false);
    }
  }

  const readOnly = modalMode === 'view';

  return (
    <>
      <SystemFeedbackStack
        error={error}
        message={message}
        errorTitle="Atenção"
        messageTitle="Operação concluída"
        onCloseError={() => setError(null)}
        onCloseMessage={() => setMessage(null)}
      />

      <SystemConfirmDialog
        open={Boolean(confirmDialog)}
        title={confirmDialog?.title ?? ''}
        description={confirmDialog?.description ?? ''}
        confirmLabel={confirmDialog?.confirmLabel ?? 'Confirmar'}
        busy={confirmBusy}
        tone="danger"
        onCancel={() => !confirmBusy && setConfirmDialog(null)}
        onConfirm={() => void handleConfirmAction()}
      />

      <LiberadosPortal
        onErro={setError}
        onSalvo={(texto) => {
          setMessage(texto);
          void loadUsuarios();
        }}
      />

      <section className="panel-surface overflow-hidden rounded-[28px]">
        <div className="flex flex-col gap-4 border-b border-[var(--line)] px-5 py-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--muted)]">Usuários e acessos</p>
            <h2 className="text-[22px] font-semibold tracking-[-0.04em] text-[var(--ink)]">Gestão de usuários da empresa ativa</h2>
            <p className="max-w-3xl text-sm leading-6 text-[var(--muted)]">
              Quem pode entrar nesta empresa e o que cada um faz.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button type="button" onClick={() => void loadUsuarios()} className="admin-btn-secondary">
              Atualizar
            </button>
            <BotaoPermitido exige="usuarios.criar" type="button" onClick={openCreateModal} disabled={!catalogo} className="admin-btn-primary">
              Novo usuário
            </BotaoPermitido>
          </div>
        </div>

        <RascunhosPendentes escopo="usuarios" oculto={loading || Boolean(modalMode)} onAbrir={continuarRascunho} />
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--nc-surface-elevated)] text-left text-[11px] uppercase tracking-[0.18em] text-[var(--muted)]">
                <th className="px-5 py-4">Usuário</th>
                <th className="px-5 py-4">Perfil</th>
                <th className="px-5 py-4">Permissões</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4">Último acesso</th>
                <th className="px-5 py-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-[var(--muted)]">
                    Carregando usuários...
                  </td>
                </tr>
              ) : usuarios.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-[var(--muted)]">
                    Nenhum usuário cadastrado para a empresa ativa.
                  </td>
                </tr>
              ) : (
                usuarios.map((usuario) => {
                  const permissoes = uniquePermissions(usuario.permissoes ?? []);
                  const canManage = canManageUsuario(usuario);
                  const ultraAdminProtegido = isUltraAdmin(usuario) && !canManage;

                  return (
                    <tr
                      key={usuario.id}
                      className={`border-b border-[rgba(15,23,42,0.08)] text-sm text-[var(--ink)] ${
                        ultraAdminProtegido ? 'bg-[rgba(15,23,42,0.02)] opacity-75' : ''
                      }`}
                    >
                      <td className="px-5 py-4">
                        <div className="space-y-1">
                          <p className="font-semibold">{usuario.nome}</p>
                          <p className="text-xs text-[var(--muted)]">{usuario.email}</p>
                          {ultraAdminProtegido ? (
                            <p className="text-[11px] font-medium text-[var(--muted)]">
                              Usuário protegido: só ele mesmo pode editar.
                            </p>
                          ) : null}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-flex rounded-full bg-[rgba(var(--accent-rgb),0.12)] px-3 py-1 text-xs font-semibold text-[var(--accent-deep)]">
                          {roleLabel(usuario.role_atual ?? usuario.role)}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="space-y-1">
                          <p className="font-semibold">{permissoes.length} permissões</p>
                          <p className="max-w-[320px] truncate text-xs text-[var(--muted)]">
                            {permissoes.slice(0, 3).join(' · ') || 'Sem permissões diretas'}
                          </p>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                            usuario.ativo
                              ? 'bg-[rgba(34,197,94,0.12)] text-[var(--mint-deep)]'
                              : 'bg-[rgba(225,29,72,0.12)] text-[var(--rose)]'
                          }`}
                        >
                          {usuario.ativo ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-sm text-[var(--muted)]">{formatDate(usuario.ultimo_login_em)}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openViewModal(usuario)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--nc-card)] text-[var(--ink)] transition hover:border-[var(--blue)] hover:text-[var(--blue)]"
                            aria-label={`Visualizar ${usuario.nome}`}
                          >
                            <EyeIcon />
                          </button>
                          <BotaoPermitido exige="usuarios.atualizar"
                            type="button"
                            onClick={() => openEditModal(usuario)}
                            disabled={!canManage}
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition ${
                              canManage
                                ? 'border-[var(--line)] bg-[var(--nc-card)] text-[var(--ink)] hover:border-[var(--blue)] hover:text-[var(--blue)]'
                                : 'cursor-not-allowed border-[var(--line)] bg-[var(--nc-surface-interactive)] text-[var(--muted)]'
                            }`}
                            aria-label={`Editar ${usuario.nome}`}
                            title={
                              canManage
                                ? `Editar ${usuario.nome}`
                                : 'Seu perfil não pode editar este usuário.'
                            }
                          >
                            <PencilIcon />
                          </BotaoPermitido>
                          <BotaoPermitido exige="usuarios.excluir"
                            type="button"
                            onClick={() => handleDelete(usuario)}
                            disabled={!canManage}
                            className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition ${
                              canManage
                                ? 'border-[rgba(225,29,72,0.16)] bg-[var(--nc-card)] text-[var(--rose)] hover:bg-[rgba(225,29,72,0.06)]'
                                : 'cursor-not-allowed border-[var(--line)] bg-[var(--nc-surface-interactive)] text-[var(--muted)]'
                            }`}
                            aria-label={`Inativar ${usuario.nome}`}
                            title={
                              canManage
                                ? `Inativar ${usuario.nome}`
                                : 'Seu perfil não pode inativar este usuário.'
                            }
                          >
                            <TrashIcon />
                          </BotaoPermitido>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {modalMode ? (
        <div className="admin-modal-overlay">
          <div role="dialog" aria-modal="true" aria-label="Usuário" className="panel-surface admin-modal-shell admin-modal-shell--xl rounded-[24px] p-4 md:p-5 shadow-[0_22px_64px_rgba(15,23,42,0.18)]">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-3">
              <div className="min-w-0">
                <p className="admin-modal-kicker">Usuários</p>
                <h3 className="admin-modal-title">
                  {modalMode === 'create' ? 'Novo usuário' : modalMode === 'edit' ? 'Editar usuário' : 'Visualizar usuário'}
                </h3>
                <p className="admin-modal-copy">
                  Vale só para a empresa ativa.
                </p>
              </div>

              <button
                type="button"
                onClick={resetModal}
                className="inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--nc-card)] px-4 text-[13px] font-semibold text-[var(--ink)] transition hover:border-[var(--blue)] hover:text-[var(--blue)]"
              >
                Fechar
              </button>
            </div>

            <AvisoRascunho rascunho={rascunho} />
            <div className="admin-modal-content mt-4 grid min-h-0 gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
              <section className="space-y-4 rounded-[24px] border border-[var(--line)] bg-[var(--nc-card)] p-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <label className="admin-field">
                    <span className="admin-label">Nome</span>
                    <input
                      className="admin-input"
                      value={form.nome}
                      onChange={(event) => updateField('nome', event.target.value)}
                      disabled={readOnly}
                    />
                  </label>
                  <label className="admin-field">
                    <span className="admin-label">E-mail</span>
                    <input
                      className="admin-input"
                      type="email"
                      value={form.email}
                      onChange={(event) => updateField('email', event.target.value)}
                      disabled={readOnly}
                    />
                  </label>
                  <label className="admin-field">
                    <span className="admin-label">{modalMode === 'edit' ? 'Nova senha' : 'Senha (opcional)'}</span>
                    <input
                      className="admin-input"
                      type="password"
                      value={form.password}
                      onChange={(event) => updateField('password', event.target.value)}
                      disabled={readOnly}
                      placeholder={modalMode === 'edit' ? 'Preencha apenas para alterar' : 'A entrada é pelo NWB ID'}
                    />
                  </label>
                  <label className="admin-field">
                    <span className="admin-label">Perfil</span>
                    <select
                      className="admin-select"
                      value={form.role}
                      onChange={(event) => updateRole(event.target.value)}
                      disabled={readOnly}
                    >
                      {/* O perfil atual aparece mesmo quando quem edita não pode concedê-lo:
                          sem ele o campo mostrava outro perfil, como se fosse o da pessoa. */}
                      {Array.from(new Set([...(catalogo?.roles ?? []), ...(form.role ? [form.role] : [])])).map((role) => (
                        <option key={role} value={role}>
                          {roleLabel(role)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="flex items-center gap-3 rounded-[18px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] px-3 py-3 text-sm text-[var(--ink)]">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4 rounded border-[var(--line)] text-[var(--blue)]"
                    checked={form.ativo}
                    onChange={(event) => updateField('ativo', event.target.checked)}
                    disabled={readOnly}
                  />
                  Usuário ativo para acessar a empresa selecionada
                </label>

                <div className="rounded-[24px] border border-[var(--line)] bg-[var(--nc-card)] p-4">
                  <div className="mb-3 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--muted)]">Permissões da empresa</p>
                    <p className="text-sm leading-6 text-[var(--muted)]">
                      O perfil já marca os acessos padrão. Ajuste se precisar.
                    </p>
                  </div>

                  <div className="space-y-4">
                    {(catalogo?.grupos ?? []).map((grupo) => (
                      <section key={grupo.grupo} className="rounded-[18px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] p-3">
                        <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--muted)]">{grupo.grupo}</p>
                        <div className="grid gap-2 md:grid-cols-2">
                          {grupo.itens.map((item) => {
                            const checked = permissionsPayload().includes(item.codigo);

                            return (
                              <label
                                key={item.codigo}
                                className={`flex items-start gap-3 rounded-[16px] border px-3 py-3 text-sm transition ${
                                  checked
                                    ? 'border-[rgba(var(--accent-rgb),0.22)] bg-[rgba(var(--accent-rgb),0.08)]'
                                    : 'border-[var(--line)] bg-[var(--nc-card)]'
                                } ${readOnly ? 'cursor-default' : 'cursor-pointer'}`}
                              >
                                <input
                                  type="checkbox"
                                  className="mt-0.5 h-4 w-4 rounded border-[var(--line)] text-[var(--blue)]"
                                  checked={checked}
                                  onChange={() => togglePermissao(item.codigo)}
                                  disabled={readOnly}
                                />
                                <span className="min-w-0">
                                  <span className="block font-semibold text-[var(--ink)]">{item.nome}</span>
                                  <span className="mt-0.5 block text-xs leading-5 text-[var(--muted)]">
                                    {item.descricao || item.codigo}
                                  </span>
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                </div>
              </section>

              <aside className="space-y-3 rounded-[24px] border border-[var(--line)] bg-[var(--nc-card)] p-4">
                <div className="admin-summary-card">
                  <p className="admin-summary-label">Empresa</p>
                  <p className="admin-summary-value">Empresa ativa</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">Este usuário será criado e controlado apenas no contexto atual.</p>
                </div>
                <div className="admin-summary-card">
                  <p className="admin-summary-label">Perfil selecionado</p>
                  <p className="admin-summary-value">{form.role ? roleLabel(form.role) : 'Não definido'}</p>
                </div>
                <div className="admin-summary-card">
                  <p className="admin-summary-label">Permissões marcadas</p>
                  <p className="admin-summary-value">{permissoesSelecionadas.length}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">As permissões diretas prevalecem sobre o padrão do perfil na empresa ativa.</p>
                </div>
                <div className="admin-summary-card">
                  <p className="admin-summary-label">Regra de negócio</p>
                  <p className="text-sm leading-6 text-[var(--muted)]">
                    Vale só para a empresa selecionada.
                  </p>
                </div>
              </aside>
            </div>

            <div className="admin-modal-footer -mx-4 mt-4 px-4 md:-mx-5 md:px-5">
              <div className="flex items-center justify-between gap-3">
                <button type="button" onClick={resetModal} className="admin-btn-secondary">
                  {modalMode === 'view' ? 'Fechar' : 'Cancelar'}
                </button>

                <button
                  type="button"
                  onClick={() => void handleSubmit()}
                  disabled={saving}
                  className="admin-btn-primary"
                >
                  {modalMode === 'view' ? 'Fechar' : saving ? 'Salvando...' : modalMode === 'edit' ? 'Salvar alterações' : 'Cadastrar usuário'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}



