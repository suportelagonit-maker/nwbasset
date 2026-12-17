/**
 * Foto de celular tem de 3 a 12 MB: demora a subir no sinal fraco e passa do
 * limite do servidor. Aqui ela vira um JPEG de algumas centenas de KB, nítido o
 * bastante para reconhecer o bem e ler um documento.
 *
 * PDF, XML e imagem pequena seguem como estão. Se o navegador não conseguir
 * abrir a imagem, vai o arquivo original e o servidor decide.
 */
export async function reduzirFoto(arquivo: File, ladoMaximo = 1920): Promise<File> {
  const ehFoto = arquivo.type.startsWith('image/') || /\.(heic|heif)$/i.test(arquivo.name);
  const aceita = /^image\/(jpeg|png|webp)$/.test(arquivo.type);

  if (!ehFoto || (aceita && arquivo.size <= 1024 * 1024)) {
    return arquivo;
  }

  try {
    const imagem = await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
    const escala = Math.min(1, ladoMaximo / Math.max(imagem.width, imagem.height));
    const tela = document.createElement('canvas');
    tela.width = Math.round(imagem.width * escala);
    tela.height = Math.round(imagem.height * escala);
    const desenho = tela.getContext('2d');

    if (!desenho) {
      return arquivo;
    }

    // Fundo branco: PNG transparente viraria preto em JPEG.
    desenho.fillStyle = '#fff';
    desenho.fillRect(0, 0, tela.width, tela.height);
    desenho.drawImage(imagem, 0, 0, tela.width, tela.height);
    imagem.close();

    const jpeg = await new Promise<Blob | null>((pronto) => tela.toBlob(pronto, 'image/jpeg', 0.82));

    if (!jpeg || (aceita && jpeg.size >= arquivo.size)) {
      return arquivo;
    }

    return new File([jpeg], `${arquivo.name.replace(/\.[^.]+$/, '') || 'foto'}.jpg`, { type: 'image/jpeg' });
  } catch {
    return arquivo;
  }
}
