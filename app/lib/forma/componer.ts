import sharp from 'sharp';
import { medidaDeTrabajo } from '@/lib/forma/medida';

export type FondoForma = 'original' | 'white' | 'transparent';

export type RecetaForma = {
  fondo: FondoForma;
  giro: number;
  centrado: boolean;
  margen: number;
  ancho: number;
  alto: number;
  mascara: Buffer | null;
};

type Caja = { x: number; y: number; span: number };

function fondoDe(fondo: FondoForma) {
  if (fondo === 'transparent') return { r: 0, g: 0, b: 0, alpha: 0 };
  return { r: 255, g: 255, b: 255, alpha: 1 };
}

async function cajaDe(mascara: Buffer, ancho: number, alto: number): Promise<Caja | null> {
  const { data, info } = await sharp(mascara).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== ancho || info.height !== alto) throw new Error('La máscara no coincide con la fotografía');
  let izquierda = ancho;
  let arriba = alto;
  let derecha = -1;
  let abajo = -1;
  for (let y = 0; y < alto; y += 1) {
    for (let x = 0; x < ancho; x += 1) {
      if (data[(y * ancho + x) * info.channels + 3] < 128) continue;
      if (x < izquierda) izquierda = x;
      if (y < arriba) arriba = y;
      if (x > derecha) derecha = x;
      if (y > abajo) abajo = y;
    }
  }
  if (derecha < 0) return null;
  return {
    x: (izquierda + derecha + 1) / 2,
    y: (arriba + abajo + 1) / 2,
    span: Math.max(derecha - izquierda + 1, abajo - arriba + 1),
  };
}

async function recortar(imagen: Buffer, ancho: number, alto: number, x: number, y: number, ventanaAncho: number, ventanaAlto: number, fondo: FondoForma) {
  const izquierda = Math.round(x - ventanaAncho / 2);
  const arriba = Math.round(y - ventanaAlto / 2);
  const margenIzquierdo = Math.max(0, -izquierda);
  const margenSuperior = Math.max(0, -arriba);
  const margenDerecho = Math.max(0, izquierda + ventanaAncho - ancho);
  const margenInferior = Math.max(0, arriba + ventanaAlto - alto);
  return sharp(imagen)
    .extend({
      left: margenIzquierdo,
      top: margenSuperior,
      right: margenDerecho,
      bottom: margenInferior,
      background: fondoDe(fondo),
    })
    .extract({
      left: izquierda + margenIzquierdo,
      top: arriba + margenSuperior,
      width: ventanaAncho,
      height: ventanaAlto,
    })
    .png()
    .toBuffer();
}

export async function orientar(original: Buffer) {
  const base = sharp(original, { failOn: 'error', animated: false }).rotate();
  const meta = await base.metadata();
  if (!meta.width || !meta.height) throw new Error('No se pudo leer la fotografía');
  const medida = medidaDeTrabajo(meta.width, meta.height);
  const trabajo = await base
    .clone()
    .resize({ width: medida.ancho, height: medida.alto, fit: 'fill' })
    .png()
    .toBuffer();
  return { ...medida, originalAncho: meta.width, originalAlto: meta.height, trabajo };
}

export async function componer(original: Buffer, receta: RecetaForma) {
  const orientada = await orientar(original);
  if (receta.ancho !== orientada.ancho || receta.alto !== orientada.alto) {
    throw new Error('La edición no corresponde a esta fotografía');
  }
  if (![0, 1, 2, 3].includes(receta.giro)) throw new Error('El giro no es válido');
  if (receta.margen < 0 || receta.margen > 40) throw new Error('El margen no es válido');

  let imagen = orientada.trabajo;
  let caja: Caja | null = null;
  if (receta.fondo !== 'original') {
    if (!receta.mascara) throw new Error('Falta la selección de la prenda');
    caja = await cajaDe(receta.mascara, receta.ancho, receta.alto);
    if (!caja) throw new Error('La selección está vacía');
    const mascara = await sharp(receta.mascara).resize(receta.ancho, receta.alto, { fit: 'fill' }).png().toBuffer();
    imagen = await sharp(imagen).ensureAlpha().composite([{ input: mascara, blend: 'dest-in' }]).png().toBuffer();
  }

  const centrar = receta.centrado && caja !== null && receta.fondo !== 'original';
  const margen = Math.min(40, Math.max(0, receta.margen)) / 100;
  const span = centrar && caja ? Math.ceil(caja.span / (1 - 2 * margen)) : 0;
  const ventanaAncho = span || receta.ancho;
  const ventanaAlto = span || receta.alto;
  if (ventanaAncho * ventanaAlto > 18_000_000) throw new Error('Reducí el margen para achicar el lienzo');
  const centroX = centrar && caja ? caja.x : receta.ancho / 2;
  const centroY = centrar && caja ? caja.y : receta.alto / 2;
  let salida = await recortar(imagen, receta.ancho, receta.alto, centroX, centroY, ventanaAncho, ventanaAlto, receta.fondo);
  if (receta.giro) {
    salida = await sharp(salida).rotate(receta.giro * 90, { background: fondoDe(receta.fondo) }).png().toBuffer();
  }
  if (receta.fondo === 'white') {
    salida = await sharp(salida).flatten({ background: '#ffffff' }).png().toBuffer();
  }
  return salida;
}
