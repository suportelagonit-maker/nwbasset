'use client';

import { useState } from 'react';

import { BotaoPermitido } from '@/components/Permissoes';
import { useEscapeToClose } from '@/hooks/use-escape-to-close';
import { AvisoRascunho } from '@/components/Rascunhos';
import { useRascunho } from '@/hooks/use-rascunho';
import { enviar as enviarDados } from '@/lib/enviar';
import { handleUnauthorizedClientResponse } from '@/lib/client-auth';

type Props = {
  divergencia: Record<string, unknown>;
  onMudou: () => void;
};

/** Situação da divergência e o registro do que foi feito para resolvê-la. */
export default function TratarDivergencia({ divergencia, onMudou }: Props) {
  const [aberto, setAberto] = useState(false);
  const [tratativa, setTratativa] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const tratada = divergencia.situacao === 'TRATADA';

  const rascunho = useRascunho({
    escopo: 'tratar-divergencia',
    alvo: String(divergencia.id),
    titulo: 'Tratar divergência',
    ativo: aberto && !tratada,
    dados: { tratativa },
    aplicar: (guardado) => setTratativa(guardado.tratativa),
  });

  function fechar() {
    setAberto(false);
    setTratativa('');
  }

  useEscapeToClose(aberto, fechar);

  async function enviar(acao: 'tratar' | 'reabrir') {
    setSalvando(true);
    setErro(null);

    try {
      const resposta = await enviarDados(`/api/admin/divergencias/${divergencia.id}/${acao}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(acao === 'tratar' ? { tratativa } : {}),
      });
      const corpo = (await resposta.json().catch(() => null)) as
        | { message?: string; errors?: Record<string, string[]> }
        | null;

      if (handleUnauthorizedClientResponse(resposta.status, corpo?.message)) {
        return;
      }

      if (!resposta.ok) {
        throw new Error(Object.values(corpo?.errors ?? {})[0]?.[0] ?? corpo?.message ?? 'Não foi possível salvar.');
      }

      rascunho.limpar();
      fechar();
      onMudou();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível salvar.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="grid justify-items-start gap-1.5">
      <span
        className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ${
          tratada ? 'bg-[rgba(34,197,94,0.12)] text-[var(--mint-deep)]' : 'bg-[rgba(225,29,72,0.12)] text-[var(--rose)]'
        }`}
      >
        {tratada ? 'Tratada' : 'Pendente'}
      </span>
      {tratada ? (
        <p className="max-w-[260px] text-[12px] text-[var(--muted)]">
          {String(divergencia.tratativa ?? '')}
          {divergencia.tratada_por_nome ? ` (${String(divergencia.tratada_por_nome)})` : ''}
        </p>
      ) : null}
      <BotaoPermitido
        exige="inventarios.atualizar"
        type="button"
        onClick={() => setAberto(true)}
        className="min-h-[44px] text-left md:min-h-[32px] text-[12px] font-semibold text-[var(--accent-deep)] underline underline-offset-2"
      >
        {tratada ? 'Reabrir' : 'Marcar como tratada'}
      </BotaoPermitido>

      {aberto ? (
        <div className="admin-dialog-overlay">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={tratada ? 'Reabrir divergência' : 'Tratar divergência'}
            className="panel-surface admin-dialog-shell rounded-[24px] p-4 shadow-[0_22px_64px_rgba(15,23,42,0.18)]"
          >
            <p className="admin-modal-kicker">Divergência</p>
            <h3 className="admin-modal-title">{tratada ? 'Reabrir divergência' : 'Marcar como tratada'}</h3>
            <p className="admin-modal-copy max-w-none">{String(divergencia.descricao ?? '')}</p>

            <AvisoRascunho rascunho={rascunho} />

            {tratada ? (
              <p className="mt-3 text-[13px] text-[var(--muted)]">
                Ela volta para a lista de pendentes e o registro do que foi feito é apagado.
              </p>
            ) : (
              <label className="admin-field mt-3">
                O que foi feito
                <textarea
                  autoFocus
                  rows={3}
                  value={tratativa}
                  onChange={(evento) => setTratativa(evento.target.value)}
                  placeholder="Ex.: transferência registrada para a Sala de TI."
                  className="admin-input min-h-[88px] py-2.5"
                />
              </label>
            )}

            {erro ? <p className="mt-3 text-[13px] font-medium text-[var(--rose)]">{erro}</p> : null}

            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={fechar} disabled={salvando} className="admin-btn-secondary">
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void enviar(tratada ? 'reabrir' : 'tratar')}
                disabled={salvando || (!tratada && tratativa.trim().length < 3)}
                className="admin-btn-primary"
              >
                {salvando ? 'Salvando…' : tratada ? 'Reabrir' : 'Marcar como tratada'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
