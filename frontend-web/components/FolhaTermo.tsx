'use client';

import { useLayoutEffect, useMemo, useRef } from 'react';

import LogoDoTermo from '@/components/LogoDoTermo';
import { dataBr, dataHoraBr, type ItemTermo, type TermoCompleto, type TransferenciaNoTermo } from '@/lib/termos-entrega';

import './folha-termo.css';

function mascara(valor: string | null | undefined, tipo: 'cpf' | 'cnpj') {
  const numeros = (valor ?? '').replace(/\D/g, '');
  if (tipo === 'cpf' && numeros.length === 11) return numeros.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (tipo === 'cnpj' && numeros.length === 14) return numeros.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return valor ?? '';
}

type Grupo = { chave: string; item: ItemTermo; itens: ItemTermo[] };

/** Peças iguais ficam numa linha só, com todos os patrimônios. */
function agrupar(itens: ItemTermo[]): Grupo[] {
  const grupos = new Map<string, Grupo>();
  for (const item of itens) {
    const chave = JSON.stringify([item.nome, item.marca, item.modelo, item.setor, item.local, item.estado, item.acessorios].map((valor) => (valor ?? '').trim().toLowerCase()));
    const grupo = grupos.get(chave) ?? { chave, item, itens: [] };
    grupo.itens.push(item);
    grupos.set(chave, grupo);
  }
  return [...grupos.values()];
}

/** 0937, 0938, 0939, 0941 -> "0937 a 0939", "0941". Nada some: a faixa só vale para números seguidos. */
function faixas(tombos: string[]): string[] {
  const partes: string[][] = [];
  for (const tombo of tombos) {
    const atual = partes[partes.length - 1];
    const anterior = atual?.[atual.length - 1];
    if (anterior && /^\d+$/.test(tombo) && tombo.length === anterior.length && Number(tombo) === Number(anterior) + 1) atual.push(tombo);
    else partes.push([tombo]);
  }
  return partes.flatMap((parte) => (parte.length > 2 ? [`${parte[0]} a ${parte[parte.length - 1]}`] : parte));
}

type Mudanca = { chave: string; dados: TransferenciaNoTermo; tombos: string[] };

/** Bens que vieram juntos, do mesmo lugar, ficam em um quadro só. */
function mudancas(itens: ItemTermo[]): Mudanca[] {
  const grupos = new Map<string, Mudanca>();
  for (const item of itens) {
    if (!item.transferencia) continue;
    const { data, motivo, de, para } = item.transferencia;
    const chave = JSON.stringify([data, motivo, de, para]);
    const grupo = grupos.get(chave) ?? { chave, dados: item.transferencia, tombos: [] };
    grupo.tombos.push(item.tombo ?? '');
    grupos.set(chave, grupo);
  }
  return [...grupos.values()];
}

const maiuscula = (valor: string | null) => (valor ? valor.charAt(0).toUpperCase() + valor.slice(1) : '');

/** Uma via do termo. Diminui a letra até caber em uma folha A4. */
export default function FolhaTermo({ termo, via, empresaId = null, logoUrl }: { termo: TermoCompleto; via?: string; empresaId?: number | null; logoUrl: string | null }) {
  const folha = useRef<HTMLElement>(null);
  const grupos = useMemo(() => agrupar(termo.itens), [termo.itens]);
  const transferencias = useMemo(() => mudancas(termo.itens), [termo.itens]);
  const [abertura, ...clausulas] = termo.texto.split('\n').map((linha) => linha.trim()).filter(Boolean);

  useLayoutEffect(() => {
    const elemento = folha.current;
    if (!elemento) return;
    const ajustar = () => {
      // No celular a folha é lida rolando; o ajuste é para o papel.
      elemento.dataset.medindo = '';
      let corpo = 10;
      elemento.style.setProperty('--corpo', `${corpo}pt`);
      const limite = Math.ceil((297 / 25.4) * 96) + 1;
      while (corpo > 7 && elemento.scrollHeight > limite) {
        corpo -= 0.25;
        elemento.style.setProperty('--corpo', `${corpo}pt`);
      }
      delete elemento.dataset.medindo;
    };
    ajustar();
    void document.fonts?.ready.then(ajustar);
    const imagens = [...elemento.querySelectorAll('img')];
    imagens.forEach((imagem) => imagem.addEventListener('load', ajustar));
    window.addEventListener('beforeprint', ajustar);
    return () => {
      imagens.forEach((imagem) => imagem.removeEventListener('load', ajustar));
      window.removeEventListener('beforeprint', ajustar);
    };
  }, [termo]);

  const assinatura = termo.assinatura;

  return (
    <article ref={folha} className="folha-termo">
      {termo.status === 'CANCELADO' ? <p className="folha-termo__cancelado">CANCELADO</p> : null}

      <header>
        <div className="folha-termo__logo"><LogoDoTermo empresaId={empresaId} nome={termo.empresa.fantasia} logoUrl={logoUrl} /></div>
        <div className="folha-termo__titulo">
          <h2>Termo de responsabilidade</h2>
          <p>{transferencias.length > 0 ? 'Transferência, guarda e uso de bens' : 'Guarda e uso de bens'}</p>
        </div>
        <div className="folha-termo__numero">
          <b>{termo.numero}</b>
          <span>Entrega em {dataBr(termo.data_entrega)}</span>
          {via ? <span>{via}</span> : null}
        </div>
      </header>

      <dl className="folha-termo__partes">
        <div>
          <dt>Quem entrega</dt>
          <dd>
            <b>{termo.empresa.nome}</b>
            {termo.empresa.cnpj ? <span>CNPJ {mascara(termo.empresa.cnpj, 'cnpj')}</span> : null}
          </dd>
        </div>
        <div>
          <dt>Quem recebe</dt>
          <dd>
            <b>{termo.pessoa.nome}</b>
            <span>CPF {mascara(termo.pessoa.cpf, 'cpf') || <i />}</span>
            <span>{[termo.pessoa.cargo, termo.pessoa.departamento ? `Setor ${termo.pessoa.departamento}` : null].filter(Boolean).join(' · ')}</span>
          </dd>
        </div>
      </dl>

      {transferencias.length > 0 ? (
        <>
          <h3>Transferência</h3>
          {transferencias.map(({ chave, dados, tombos }) => {
            const entreEmpresas = dados.de.cnpj !== dados.para.cnpj || dados.de.empresa !== dados.para.empresa;
            return (
              <div key={chave} className="folha-termo__mudanca">
                <dl>
                  {([['De', dados.de], ['Para', dados.para]] as const).map(([rotulo, lado]) => (
                    <div key={rotulo}>
                      <dt>{rotulo}</dt>
                      <dd>
                        <b>{lado.responsavel ?? 'Sem responsável'}</b>
                        <span>{[lado.setor, lado.local].filter(Boolean).join(' · ')}</span>
                        {entreEmpresas ? <span>{[lado.empresa, lado.cnpj ? `CNPJ ${mascara(lado.cnpj, 'cnpj')}` : null].filter(Boolean).join(' · ')}</span> : null}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p>Em {dataBr(dados.data)}. Motivo: {dados.motivo}.{transferencias.length > 1 || tombos.length < termo.itens.length ? ` Patrimônio: ${faixas(tombos).join(', ')}.` : ''}</p>
              </div>
            );
          })}
        </>
      ) : null}

      <h3>Bens entregues <span>{termo.itens.length === 1 ? '1 item' : `${termo.itens.length} itens`}</span></h3>
      <table>
        <thead><tr><th>Qtd.</th><th>Bem</th><th>Patrimônio</th><th>Setor e local</th><th>Estado e acessórios</th></tr></thead>
        <tbody>
          {grupos.map(({ chave, item, itens }) => {
            const comSerie = itens.some((unidade) => unidade.serie);
            return (
              <tr key={chave}>
                <td className="folha-termo__qtd">{itens.length}</td>
                <td><b>{item.nome}</b><small>{[item.marca, item.modelo].filter(Boolean).join(' ') || item.tipo}</small></td>
                <td>
                  <span className="folha-termo__tombos">
                    {comSerie
                      ? itens.map((unidade) => <span key={unidade.id}>{unidade.tombo}{unidade.serie ? <em> série {unidade.serie}</em> : null}</span>)
                      : faixas(itens.map((unidade) => unidade.tombo ?? '')).map((faixa) => <span key={faixa}>{faixa}</span>)}
                  </span>
                </td>
                <td>{item.setor}{item.setor && item.local ? <small>{item.local}</small> : item.local}</td>
                <td>{[maiuscula(item.estado), item.acessorios].filter(Boolean).join('. ')}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="folha-termo__uso">
        <b>Uso</b> {termo.uso_exclusivo ? 'exclusivo de quem recebe.' : `compartilhado: ${termo.uso_descricao ?? ''}`}
        {termo.observacoes ? <> &nbsp; <b>Observações</b> {termo.observacoes}</> : null}
      </p>

      <h3>Compromisso</h3>
      <p>{abertura}</p>
      <div className="folha-termo__clausulas">
        {clausulas.map((trecho) => <p key={trecho}>{trecho}</p>)}
      </div>

      <div className="folha-termo__fim">
        <div className="folha-termo__assinaturas">
          <div>
            <div className="folha-termo__traco">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {assinatura?.imagem ? <img src={assinatura.imagem} alt={`Assinatura de ${termo.pessoa.nome}`} /> : null}
            </div>
            <b>{termo.pessoa.nome}</b>Quem recebe
          </div>
          <div><div className="folha-termo__traco" /><b>{termo.emitido_por ?? '\u00a0'}</b>Setor de patrimônio</div>
          <div><div className="folha-termo__traco" /><b>&nbsp;</b>Direção administrativa</div>
        </div>
        {assinatura ? (
          <p className="folha-termo__prova">
            <b>Assinado eletronicamente</b> por {termo.pessoa.nome} em {dataHoraBr(assinatura.em)}, pelo endereço {assinatura.ip}. “{assinatura.declaracao}”
            <br />Código do documento: {assinatura.codigo}
            {assinatura.integro ? null : <b> · ATENÇÃO: o conteúdo mudou depois da assinatura.</b>}
          </p>
        ) : (
          <p className="folha-termo__data">Assinado em ____ / ____ / ________</p>
        )}
        <div className="folha-termo__devolucao">
          <b>Devolução</b>
          <span>Data ___ / ___ / ______</span><span>Estado <i /></span><span>Recebido por <i /></span>
        </div>
      </div>
    </article>
  );
}
