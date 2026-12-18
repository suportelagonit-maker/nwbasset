'use client';

import { useState } from 'react';

import LeitorCodigo from '@/components/LeitorCodigo';
import { useEscapeToClose } from '@/hooks/use-escape-to-close';
import { AvisoRascunho } from '@/components/Rascunhos';
import { useRascunho } from '@/hooks/use-rascunho';
import { enviar } from '@/lib/enviar';
import { handleUnauthorizedClientResponse } from '@/lib/client-auth';

type Registro = Record<string, unknown>;
type Copia = { chave: number; etiqueta: string; serie: string };
type Leitura = { chave: number; campo: 'etiqueta' | 'serie' } | null;

const texto = (valor: unknown) => String(valor ?? '').trim();
const LIMITE = 20;

/**
 * Cadastra outras peças iguais a um bem: copia tudo e pede só o que muda em
 * cada uma, a etiqueta e o número de série.
 */
export default function DuplicarBem({
  bem,
  plaquetas,
  onFechar,
  onSalvo,
}: {
  bem: Registro;
  plaquetas: Registro[];
  onFechar: () => void;
  onSalvo: (mensagem: string) => void;
}) {
  const [copias, setCopias] = useState<Copia[]>([{ chave: 1, etiqueta: '', serie: '' }]);
  const [fotos, setFotos] = useState(true);
  const [documentos, setDocumentos] = useState(true);
  const [leitura, setLeitura] = useState<Leitura>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');

  const rascunho = useRascunho({
    escopo: 'duplicar-bem',
    alvo: String(bem.id),
    titulo: `Duplicar ${texto(bem.nome)}`,
    ativo: true,
    dados: { copias, fotos, documentos },
    aplicar: (guardado) => {
      // Etiqueta usada em outro bem enquanto o rascunho esperava volta em branco.
      const disponivel = (etiqueta: string) => livres.length === 0 || livres.some((item) => numeroDa(item) === etiqueta);
      setCopias(guardado.copias.map((copia) => (disponivel(copia.etiqueta) ? copia : { ...copia, etiqueta: '' })));
      setFotos(guardado.fotos);
      setDocumentos(guardado.documentos);
    },
  });

  useEscapeToClose(leitura === null && !salvando, onFechar);

  const livres = plaquetas
    .filter((item) => item.bem_patrimonial_id === null || item.bem_patrimonial_id === undefined)
    .filter((item) => !item.filial_id || texto(item.filial_id) === texto(bem.filial_id));
  const numeroDa = (item: Registro) => texto(item.numero_plaqueta ?? item.codigo_plaqueta);
  const temFotos = Array.isArray(bem.imagens) && bem.imagens.length > 0;
  const temDocumentos = Array.isArray(bem.documentos) && bem.documentos.length > 0;
  const nome = texto(bem.nome);
  const pronto = copias.every((copia) => copia.etiqueta !== '');

  function mudar(chave: number, dados: Partial<Copia>) {
    setErro('');
    setCopias((atuais) => atuais.map((copia) => (copia.chave === chave ? { ...copia, ...dados } : copia)));
  }

  function etiquetaLida(codigo: string) {
    const alvo = codigo.trim().toLowerCase();
    return livres.find((item) =>
      [item.numero_plaqueta, item.codigo_plaqueta, item.codigo_barras_conteudo].some((valor) => texto(valor).toLowerCase() === alvo),
    );
  }

  async function salvar() {
    setSalvando(true);
    setErro('');
    try {
      const resposta = await enviar(`/api/admin/bens/${bem.id}/duplicar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          copias: copias.map((copia) => ({ numero_tombo: copia.etiqueta, numero_serie: copia.serie.trim() || null })),
          copiar_fotos: fotos,
          copiar_documentos: documentos,
        }),
      });
      const corpo = (await resposta.json().catch(() => null)) as { message?: string; errors?: Record<string, string[]> } | null;

      if (handleUnauthorizedClientResponse(resposta.status, corpo?.message)) {
        return;
      }
      if (!resposta.ok) {
        throw new Error(Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.message ?? 'Não foi possível duplicar o bem.');
      }

      rascunho.limpar();
      const etiquetas = copias.map((copia) => copia.etiqueta).join(', ');
      onSalvo(copias.length === 1 ? `Cópia criada com a etiqueta ${etiquetas}.` : `${copias.length} cópias criadas, com as etiquetas ${etiquetas}.`);
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível duplicar o bem.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <>
      <div className="admin-modal-overlay">
        <div role="dialog" aria-modal="true" aria-labelledby="duplicar-titulo" className="panel-surface admin-modal-shell w-full max-w-xl rounded-[24px] p-4 md:p-5">
          <div className="flex items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
            <div className="min-w-0">
              <h3 id="duplicar-titulo" className="admin-modal-title">Duplicar bem</h3>
              <p className="admin-modal-copy">
                {texto(bem.numero_tombo)} · {nome}
              </p>
            </div>
            <button type="button" className="admin-btn-secondary shrink-0" onClick={onFechar} disabled={salvando}>Fechar</button>
          </div>

          <AvisoRascunho rascunho={rascunho} />
          <div className="admin-modal-content mt-3 space-y-3 pr-1">
            <p className="text-sm leading-6 text-[var(--muted)]">
              Tudo é copiado. Informe só o que muda em cada peça.
            </p>

            {livres.length === 0 ? (
              <p role="alert" className="rounded-[16px] border border-[var(--line)] px-4 py-3 text-sm text-[var(--rose)]">
                Não há etiqueta livre. Registre novos números em Plaquetas / QR Code.
              </p>
            ) : null}

            {copias.map((copia, indice) => {
              const usadas = copias.filter((outra) => outra.chave !== copia.chave).map((outra) => outra.etiqueta);
              return (
                <fieldset key={copia.chave} className="rounded-[18px] border border-[var(--line)] bg-[var(--nc-surface-elevated)] p-3">
                  <legend className="px-1 text-sm font-semibold text-[var(--ink)]">Cópia {indice + 1}</legend>
                  <label className="admin-field">
                    <span className="admin-label">Nova etiqueta</span>
                    <select className="admin-select" value={copia.etiqueta} onChange={(evento) => mudar(copia.chave, { etiqueta: evento.target.value })}>
                      <option value="">Escolha a etiqueta</option>
                      {livres
                        .map(numeroDa)
                        .filter((numero) => !usadas.includes(numero))
                        .map((numero) => (
                          <option key={numero} value={numero}>{numero}</option>
                        ))}
                    </select>
                  </label>
                  <button type="button" className="admin-btn-secondary mt-2" onClick={() => setLeitura({ chave: copia.chave, campo: 'etiqueta' })}>
                    Ler etiqueta com a câmera
                  </button>
                  <label className="admin-field mt-3">
                    <span className="admin-label">Novo número de série</span>
                    <input className="admin-input" value={copia.serie} maxLength={120} autoCapitalize="characters" autoComplete="off" onChange={(evento) => mudar(copia.chave, { serie: evento.target.value })} />
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button type="button" className="admin-btn-secondary" onClick={() => setLeitura({ chave: copia.chave, campo: 'serie' })}>
                      Ler número de série
                    </button>
                    {copias.length > 1 ? (
                      <button type="button" className="admin-btn-secondary" onClick={() => setCopias((atuais) => atuais.filter((outra) => outra.chave !== copia.chave))}>
                        Remover cópia {indice + 1}
                      </button>
                    ) : null}
                  </div>
                </fieldset>
              );
            })}

            <button
              type="button"
              className="admin-btn-secondary w-full"
              disabled={copias.length >= Math.min(LIMITE, livres.length)}
              onClick={() => setCopias((atuais) => [...atuais, { chave: Math.max(...atuais.map((c) => c.chave)) + 1, etiqueta: '', serie: '' }])}
            >
              Adicionar outra cópia
            </button>

            {temFotos ? (
              <label className="flex items-center gap-3 text-sm text-[var(--ink)]">
                <input type="checkbox" checked={fotos} onChange={(evento) => setFotos(evento.target.checked)} /> Copiar as fotos
              </label>
            ) : null}
            {temDocumentos ? (
              <label className="flex items-center gap-3 text-sm text-[var(--ink)]">
                <input type="checkbox" checked={documentos} onChange={(evento) => setDocumentos(evento.target.checked)} /> Copiar a nota fiscal ou o termo de doação
              </label>
            ) : null}

            {erro ? <p role="alert" className="text-sm font-medium text-[var(--rose)]">{erro}</p> : null}
          </div>

          <div className="mt-3 flex justify-end border-t border-[var(--line)] pt-3">
            <button type="button" className="admin-btn-primary" disabled={!pronto || salvando} onClick={() => void salvar()}>
              {salvando ? 'Criando...' : copias.length === 1 ? 'Criar cópia' : `Criar ${copias.length} cópias`}
            </button>
          </div>
        </div>
      </div>

      <LeitorCodigo
        aberto={leitura !== null}
        onFechar={() => setLeitura(null)}
        titulo={leitura?.campo === 'serie' ? 'Ler número de série' : 'Ler a nova etiqueta'}
        descricao={leitura?.campo === 'serie' ? 'Aponte para o código de barras do número de série, no próprio equipamento ou na caixa.' : 'Aponte para a etiqueta que vai nesta peça.'}
        validar={(codigo) => {
          if (leitura?.campo !== 'etiqueta') {
            return null;
          }
          const lida = etiquetaLida(codigo);
          if (!lida) {
            return `A etiqueta ${codigo} não está livre nesta empresa.`;
          }
          return copias.some((copia) => copia.chave !== leitura.chave && copia.etiqueta === numeroDa(lida)) ? 'Essa etiqueta já está em outra cópia.' : null;
        }}
        onLer={(codigo) => {
          if (leitura?.campo === 'serie') {
            mudar(leitura.chave, { serie: codigo.trim() });
          } else if (leitura) {
            const lida = etiquetaLida(codigo);
            if (lida) {
              mudar(leitura.chave, { etiqueta: numeroDa(lida) });
            }
          }
        }}
      />
    </>
  );
}
