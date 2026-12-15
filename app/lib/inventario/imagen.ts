import sharp from 'sharp';

const MAXIMO = 8 * 1024 * 1024;

export function firmaValida(buffer: Buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true;
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return true;
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return true;
  return false;
}

export async function optimizarFoto(buffer: Buffer) {
  if (buffer.byteLength > MAXIMO) throw new Error('La foto supera 8 MB');
  if (!firmaValida(buffer)) throw new Error('La foto tiene que ser JPG, PNG o WebP');

  const base = sharp(buffer, { failOn: 'error', animated: false }).rotate();
  const meta = await base.metadata();
  if (!meta.width || !meta.height) throw new Error('No se pudo leer la foto');

  const ficha = await base
    .clone()
    .resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  const mini = await base
    .clone()
    .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 72 })
    .toBuffer();

  if (ficha.byteLength > 900_000 || mini.byteLength > 900_000) {
    throw new Error('La foto sigue siendo demasiado pesada');
  }

  const salida = await sharp(ficha).metadata();
  return {
    ficha,
    mini,
    ancho: salida.width ?? meta.width,
    alto: salida.height ?? meta.height,
    bytes: ficha.byteLength,
  };
}

export async function derivarBuffer(buffer: Buffer) {
  const base = sharp(buffer, { failOn: 'error', animated: false });
  const meta = await base.metadata();
  if (!meta.width || !meta.height || meta.width * meta.height > 18_000_000) {
    throw new Error('La foto sigue siendo demasiado pesada');
  }

  async function salida(calidadFicha: number, calidadMini: number) {
    const ficha = await base
      .clone()
      .resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: calidadFicha })
      .toBuffer();
    const mini = await base
      .clone()
      .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: calidadMini })
      .toBuffer();
    return { ficha, mini };
  }

  let derivadas = await salida(82, 72);
  if (derivadas.ficha.byteLength > 900_000 || derivadas.mini.byteLength > 900_000) {
    derivadas = await salida(70, 62);
  }
  if (derivadas.ficha.byteLength > 900_000 || derivadas.mini.byteLength > 900_000) {
    throw new Error('La foto sigue siendo demasiado pesada');
  }
  const medida = await sharp(derivadas.ficha).metadata();
  return {
    ficha: derivadas.ficha,
    mini: derivadas.mini,
    ancho: medida.width ?? meta.width,
    alto: medida.height ?? meta.height,
    bytes: derivadas.ficha.byteLength,
  };
}
