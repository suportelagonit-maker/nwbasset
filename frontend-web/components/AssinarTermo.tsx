'use client';

import { useEffect, useState, type FormEvent } from 'react';

import FolhaTermo from '@/components/FolhaTermo';
import LogoNwbAsset from '@/components/LogoNwbAsset';
import QuadroAssinatura from '@/components/QuadroAssinatura';
import { enviar } from '@/lib/enviar';
import { dataHoraBr, type TermoCompleto } from '@/lib/termos-entrega';

type Capa = { numero: string; empresa: string; primeiro_nome: string; assinado: boolean };
type Documento = TermoCompleto & { logo_url: string | null; declaracao: string };

const mascararCpf = (valor: string) =>
  valor.replace(/\D/g, '').slice(0, 11).replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');

async function pedir<T>(codigo: string, acao = '', dados?: unknown): Promise<T> {
  const resposta = await enviar(`/api/publico/termos/${codigo}${acao}`, dados
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(dados) }
    : { cache: 'no-store' });
  const corpo = (await resposta.json().catch(() => null)) as { data?: T; message?: string; errors?: Record<string, string[]> } | null;
  if (resposta.status === 429) throw new Error('Muitas tentativas seguidas. Espere um minuto e tente de novo.');
  if (resposta.status === 503) throw new Error('Sem internet. Confira a conexão e tente de novo.');
  if (!resposta.ok || !corpo?.data) throw Object.assign(new Error(Object.values(corpo?.errors ?? {}).flat()[0] ?? corpo?.message ?? 'Não foi possível abrir o termo.'), { fim: resposta.status === 410 || resposta.status === 404 });
  return corpo.data;
}

/** Página que a pessoa abre pelo QR Code: confirma o CPF, lê e assina. */
export default function AssinarTermo({ codigo }: { codigo: string }) {
  const [capa, setCapa] = useState<Capa | null>(null);
  const [termo, setTermo] = useState<Documento | null>(null);
  const [cpf, setCpf] = useState('');
  const [assinatura, setAssinatura] = useState<string | null>(null);
  const [aceite, setAceite] = useState(false);
  const [erro, setErro] = useState('');
  const [invalido, setInvalido] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  const falhou = (falha: unknown) => {
    setErro(falha instanceof Error ? falha.message : 'Não foi possível concluir.');
    if ((falha as { fim?: boolean }).fim) { setInvalido(true); setTermo(null); }
  };

  useEffect(() => {
    // O papel do termo é claro; a página acompanha, mesmo com o aparelho no escuro.
    document.documentElement.classList.remove('dark');
    document.documentElement.style.colorScheme = 'light';
    pedir<Capa>(codigo).then(setCapa).catch(falhou);
  }, [codigo]);

  async function fazer(acao: '/abrir' | '/assinar', dados: Record<string, unknown>) {
    setOcupado(true);
    setErro('');
    try {
      setTermo(await pedir<Documento>(codigo, acao, { cpf, ...dados }));
      window.scrollTo({ top: 0 });
    } catch (falha) {
      falhou(falha);
    } finally {
      setOcupado(false);
    }
  }

  if (!termo) {
    return (
      <main className="assinar">
        <LogoNwbAsset altura={34} />
        <form className="assinar__caixa" onSubmit={(evento: FormEvent) => { evento.preventDefault(); void fazer('/abrir', {}); }}>
          {invalido ? (
            <><h1>Link sem validade</h1><p>{erro}</p></>
          ) : capa ? (
            <>
              <h1>{`Olá, ${capa.primeiro_nome}`}</h1>
              <p>{capa.assinado ? `Você já assinou o termo ${capa.numero}. Digite o seu CPF para ver a sua via.` : `${capa.empresa} vai entregar bens a você. Digite o seu CPF para ler o termo ${capa.numero} e assinar.`}</p>
              <label className="admin-field">
                Seu CPF
                <input className="admin-input" inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" value={cpf} onChange={(evento) => { setErro(''); setCpf(mascararCpf(evento.target.value)); }} />
              </label>
              {erro ? <p role="alert" className="assinar__erro">{erro}</p> : null}
              <button type="submit" className="admin-btn-primary w-full" disabled={ocupado || cpf.length < 14}>{ocupado ? 'Abrindo...' : 'Abrir o termo'}</button>
            </>
          ) : (
            <p>{erro || 'Abrindo o termo...'}</p>
          )}
        </form>
      </main>
    );
  }

  return (
    <main className="termo-pagina assinar-termo">
      <div className="termo-barra">
        {termo.assinatura ? (
          <>
            <div role="status"><h1>Termo assinado</h1><p>Em {dataHoraBr(termo.assinatura.em)}. Guarde a sua via. Este link abre por 30 dias.</p></div>
            <button type="button" className="admin-btn-primary" onClick={() => window.print()}>Salvar ou imprimir minha via</button>
          </>
        ) : (
          <div><h1>Leia antes de assinar</h1><p>Confira os bens e o compromisso. O quadro para assinar está no final.</p></div>
        )}
      </div>

      <FolhaTermo termo={termo} via={termo.assinatura ? '2ª via: quem recebe' : undefined} logoUrl={termo.logo_url} />

      {termo.status === 'EMITIDO' ? (
        <section className="assinar__caixa assinar__final nao-imprimir">
          <h2>Assinatura</h2>
          <QuadroAssinatura onMudar={(imagem) => { setErro(''); setAssinatura(imagem); }} />
          <label className="assinar__aceite"><input type="checkbox" checked={aceite} onChange={(evento) => setAceite(evento.target.checked)} /><span>{termo.declaracao}</span></label>
          <p className="assinar__nota">Junto da assinatura ficam guardados a data, a hora, o endereço de internet e o modelo do aparelho, só para comprovar quem assinou.</p>
          {erro ? <p role="alert" className="assinar__erro">{erro}</p> : null}
          <button type="button" className="admin-btn-primary w-full" disabled={ocupado || !assinatura || !aceite} onClick={() => void fazer('/assinar', { assinatura, aceite })}>
            {ocupado ? 'Assinando...' : 'Assinar o termo'}
          </button>
        </section>
      ) : null}
    </main>
  );
}
