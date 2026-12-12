import sharp from 'sharp';
import {
  extraerCaracteristicas,
  normalizarImagen,
  serializarCaracteristicas,
} from '../../../motor-visual/src/index';
import type { CaracteristicasVisuales } from '../../../motor-visual/src/types';
import type { DescriptorSerializado } from '../../../motor-visual/src/serializacion';

const MAXIMO = 8 * 1024 * 1024;

function firmaValida(buffer: Buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true;
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return true;
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return true;
  return false;
}

export type FotoProcesada = {
  caracteristicas: CaracteristicasVisuales;
  serializado: DescriptorSerializado;
  webp: Buffer;
  ancho: number;
  alto: number;
  msDecodificacion: number;
  msExtraccion: number;
};

export async function procesarFotoLaboratorio(buffer: Buffer): Promise<
  { ok: true; valor: FotoProcesada } | { ok: false; detalle: string }
> {
  if (buffer.byteLength === 0) return { ok: false, detalle: 'La foto está vacía.' };
  if (buffer.byteLength > MAXIMO) return { ok: false, detalle: 'La foto supera 8 MB.' };
  if (!firmaValida(buffer)) return { ok: false, detalle: 'La foto tiene que ser JPG, PNG o WebP.' };

  const inicioDecodificacion = performance.now();
  let pixels: Uint8ClampedArray;
  let width: number;
  let height: number;
  try {
    const { data, info } = await sharp(buffer, { failOn: 'error', animated: false })
      .rotate()
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (!info.width || !info.height) return { ok: false, detalle: 'No se pudo leer el tamaño de la foto.' };
    const copia = new ArrayBuffer(data.byteLength);
    pixels = new Uint8ClampedArray(copia);
    pixels.set(data);
    width = info.width;
    height = info.height;
  } catch {
    return { ok: false, detalle: 'No se pudo decodificar la foto.' };
  }
  const msDecodificacion = performance.now() - inicioDecodificacion;

  const inicioExtraccion = performance.now();
  const normalizada = await normalizarImagen({ data: pixels, width, height, colorSpace: 'srgb' } as ImageData);
  if (!normalizada.ok) return { ok: false, detalle: normalizada.error.detalle };
  const extraida = extraerCaracteristicas(normalizada.valor);
  if (!extraida.ok) return { ok: false, detalle: extraida.error.detalle };
  const msExtraccion = performance.now() - inicioExtraccion;

  try {
    const webp = await sharp(buffer, { failOn: 'error', animated: false })
      .rotate()
      .resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    if (webp.byteLength > 900_000) return { ok: false, detalle: 'La foto sigue siendo demasiado pesada.' };
    return {
      ok: true,
      valor: {
        caracteristicas: extraida.valor,
        serializado: serializarCaracteristicas(extraida.valor),
        webp,
        ancho: width,
        alto: height,
        msDecodificacion,
        msExtraccion,
      },
    };
  } catch {
    return { ok: false, detalle: 'No se pudo guardar una copia de la foto.' };
  }
}
