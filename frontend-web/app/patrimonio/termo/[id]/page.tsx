import { notFound, redirect } from 'next/navigation';

import BotaoImprimir from '@/components/BotaoImprimir';
import LogoDoTermo from '@/components/LogoDoTermo';
import { API_BASE_URL } from '@/lib/api-base';
import { getAuthSession } from '@/lib/auth-session';
import { dataBr, type TermoCompleto } from '@/lib/termos-entrega';

import './termo.css';

const VIAS = ['1ª via: instituição', '2ª via: quem recebe'];

function mascara(valor: string | null, tipo: 'cpf' | 'cnpj') {
  const numeros = (valor ?? '').replace(/\D/g, '');
  if (tipo === 'cpf' && numeros.length === 11) return numeros.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  if (tipo === 'cnpj' && numeros.length === 14) return numeros.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  return valor ?? '';
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string | null | undefined }) {
  return (
    <div>
      <dt>{rotulo}</dt>
      <dd>{valor?.trim() || <span className="termo-linha" />}</dd>
    </div>
  );
}

/** Impressão do termo: duas vias iguais, uma por página. */
export default async function TermoEntregaPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getAuthSession();
  if (!session.token || !session.empresaId) redirect('/login');

  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const resposta = await fetch(`${API_BASE_URL}/termos-entrega/${id}`, {
    cache: 'no-store',
    headers: { Accept: 'application/json', Authorization: `Bearer ${session.token}`, 'X-Empresa-Id': String(session.empresaId) },
  }).catch(() => null);
  if (resposta?.status === 401) redirect('/login');
  if (!resposta?.ok) notFound();
  const { data: termo } = (await resposta.json()) as { data: TermoCompleto };

  return (
    <main className="termo-pagina">
      <header className="termo-barra">
        <div>
          <h1>Termo {termo.numero}</h1>
          <p>Saem 2 vias. As duas são assinadas: uma fica com a instituição e a outra com {termo.pessoa.nome}.</p>
        </div>
        <BotaoImprimir />
      </header>

      {VIAS.map((via) => (
        <article key={via} className="termo-folha">
          {termo.status === 'CANCELADO' ? <p className="termo-cancelado">CANCELADO</p> : null}
          <div className="termo-cabecalho">
            <LogoDoTermo empresaId={session.empresaId} nome={termo.empresa.fantasia} logoUrl={session.empresaLogoUrl} />
            <div>
              <h2>Termo de responsabilidade pela guarda e uso de bens</h2>
              <p>{termo.empresa.nome}{termo.empresa.cnpj ? ` · CNPJ ${mascara(termo.empresa.cnpj, 'cnpj')}` : ''}</p>
            </div>
            <div className="termo-numero">
              <b>{termo.numero}</b>
              <span>Entrega: {dataBr(termo.data_entrega)}</span>
              <span>{via}</span>
            </div>
          </div>

          <h3>Quem recebe</h3>
          <dl className="termo-dados">
            <Dado rotulo="Nome" valor={termo.pessoa.nome} />
            <Dado rotulo="CPF" valor={mascara(termo.pessoa.cpf, 'cpf')} />
            <Dado rotulo="Cargo ou função" valor={termo.pessoa.cargo} />
            <Dado rotulo="Setor" valor={termo.pessoa.departamento} />
          </dl>

          <h3>Bens entregues</h3>
          <table>
            <thead><tr><th>Patrimônio</th><th>Bem</th><th>Marca e modelo</th><th>Nº de série</th><th>Local</th><th>Estado e acessórios</th></tr></thead>
            <tbody>
              {termo.itens.map((item) => (
                <tr key={item.id}>
                  <td><b>{item.tombo}</b></td>
                  <td>{item.nome}<small>{item.tipo}</small></td>
                  <td>{[item.marca, item.modelo].filter(Boolean).join(' ')}</td>
                  <td>{item.serie}</td>
                  <td>{item.local}</td>
                  <td>{[item.estado ? item.estado.charAt(0).toUpperCase() + item.estado.slice(1) : '', item.acessorios].filter(Boolean).join('. ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="termo-uso">
            <b>Uso:</b> {termo.uso_exclusivo ? 'exclusivo de quem recebe.' : `compartilhado. ${termo.uso_descricao ?? ''}`}
            {termo.observacoes ? <> <b>Observações:</b> {termo.observacoes}</> : null}
          </p>

          <h3>Compromisso</h3>
          <p className="termo-texto">{termo.texto}</p>

          <div className="termo-assinaturas">
            <div><span>{termo.pessoa.nome}</span>Voluntário(a) ou colaborador(a)</div>
            <div><span>&nbsp;</span>Responsável pelo patrimônio</div>
            <div><span>&nbsp;</span>Direção administrativa</div>
          </div>
          <p className="termo-data">Assinado em ____ / ____ / ________</p>

          <div className="termo-devolucao">
            <b>Devolução</b> (preencher quando os bens voltarem)
            <p>Data ____ / ____ / ________ &nbsp; Estado: ______________________________________________________</p>
            <p>Devolvido por: ______________________________ &nbsp; Recebido por: ______________________________</p>
          </div>
        </article>
      ))}
    </main>
  );
}
