/**
 * Gera o favicon, os ícones do aplicativo e o logo dos PDFs a partir do ícone
 * oficial do NWB Asset no NC Design System (o mesmo do cartão no portal).
 * Rodar quando o ícone mudar no DS: node scripts/gerar-icones.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const ler = (nome) => readFileSync(new URL(`../node_modules/@nwb/product-icons/svg/${nome}.svg`, import.meta.url), 'utf8');
const sair = (nome) => new URL(`../public/${nome}`, import.meta.url);
const png = (svg, tamanho) => sharp(Buffer.from(svg), { density: 72 * Math.ceil(tamanho / 64) }).resize(tamanho, tamanho).png().toBuffer();

const icone = ler('nwb-asset');
// Sem cantos arredondados: o iPhone e o Android aplicam o próprio recorte.
const cheio = icone.replaceAll('rx="15"', 'rx="0"');

writeFileSync(sair('nwb-asset.svg'), icone);
for (const [nome, svg, tamanho] of [
  ['Favicon.png', icone, 48],
  ['icon-192.png', icone, 192],
  ['icon-512.png', icone, 512],
  ['icon-maskable-192.png', cheio, 192],
  ['icon-maskable-512.png', cheio, 512],
  // O aviso do Android usa só a silhueta: precisa do fundo transparente.
  ['icon-aviso.png', ler('nwb-asset-mono').replaceAll('currentColor', '#FFFFFF'), 96],
]) {
  writeFileSync(sair(nome), await png(svg, tamanho));
}
writeFileSync(sair('apple-touch-icon.png'), await sharp(await png(cheio, 180)).flatten({ background: '#8B5E34' }).png().toBuffer());

// favicon.ico: alguns navegadores e atalhos pedem este endereço direto.
const ico = await png(icone, 48);
const cabecalho = Buffer.alloc(22);
cabecalho.writeUInt16LE(1, 2);
cabecalho.writeUInt16LE(1, 4);
cabecalho.writeUInt8(48, 6);
cabecalho.writeUInt8(48, 7);
cabecalho.writeUInt16LE(1, 10);
cabecalho.writeUInt16LE(32, 12);
cabecalho.writeUInt32LE(ico.length, 14);
cabecalho.writeUInt32LE(22, 18);
writeFileSync(sair('favicon.ico'), Buffer.concat([cabecalho, ico]));
