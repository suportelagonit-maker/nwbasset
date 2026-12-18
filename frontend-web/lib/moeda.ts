/** Moedas aceitas no valor de aquisição. O patrimônio é sempre somado em reais. */
export const MOEDAS = [
  { value: 'BRL', label: 'Real (R$)', simbolo: 'R$' },
  { value: 'USD', label: 'Dólar americano (US$)', simbolo: 'US$' },
  { value: 'EUR', label: 'Euro (€)', simbolo: '€' },
  { value: 'GBP', label: 'Libra esterlina (£)', simbolo: '£' },
  { value: 'CAD', label: 'Dólar canadense (C$)', simbolo: 'C$' },
  { value: 'CHF', label: 'Franco suíço (CHF)', simbolo: 'CHF' },
  { value: 'JPY', label: 'Iene (¥)', simbolo: '¥' },
  { value: 'ARS', label: 'Peso argentino (AR$)', simbolo: 'AR$' },
];

export const simboloDaMoeda = (codigo: unknown) => MOEDAS.find((item) => item.value === codigo)?.simbolo ?? 'R$';
export const moedaEstrangeira = (codigo: unknown) => Boolean(codigo) && codigo !== 'BRL';

/** "1190.1" -> "1.190,10". Vazio ou inválido -> "". */
export function formatarValor(canonico: string, casas = 2): string {
  const numero = Number(canonico);
  if (canonico.trim() === '' || !Number.isFinite(numero)) return '';
  return numero.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: casas });
}

/** Digitação -> texto com pontos de milhar e uma só vírgula: "119010,5" -> "119.010,5". */
export function mascararValor(texto: string, casas = 2): string {
  const limpo = texto.replace(/[^\d,]/g, '');
  const virgula = limpo.indexOf(',');
  const inteiro = (virgula < 0 ? limpo : limpo.slice(0, virgula)).slice(0, 12).replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return virgula < 0 ? inteiro : `${inteiro || '0'},${limpo.slice(virgula + 1).replace(/,/g, '').slice(0, casas)}`;
}

/** "1.190,10" -> "1190.10", o formato que vai para o servidor. */
export const paraCanonico = (texto: string) => texto.replace(/\./g, '').replace(',', '.').replace(/\.$/, '');
