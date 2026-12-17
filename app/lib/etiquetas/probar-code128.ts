import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from '@zxing/library';
import { codificarCode128, decodificarCode128 } from './code128.ts';

const CODIGOS = ['1071', '1072', '1073', '1074', '1075', '1076', '1077', '1078', '1079', '1080'];

function leerConZxing(bits: string) {
  const modulo = 3;
  const margen = 24;
  const altoBarras = 90;
  const alto = altoBarras + margen * 2;
  const ancho = bits.length * modulo + margen * 2;
  const luminancia = new Uint8ClampedArray(ancho * alto);
  luminancia.fill(255);
  for (let fila = margen; fila < margen + altoBarras; fila += 1) {
    for (let columna = 0; columna < bits.length; columna += 1) {
      if (bits[columna] !== '1') continue;
      for (let pixel = 0; pixel < modulo; pixel += 1) {
        luminancia[fila * ancho + margen + columna * modulo + pixel] = 0;
      }
    }
  }
  const fuente = new RGBLuminanceSource(luminancia, ancho, alto);
  const mapa = new BinaryBitmap(new HybridBinarizer(fuente));
  const lector = new MultiFormatReader();
  const pistas = new Map();
  pistas.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128]);
  pistas.set(DecodeHintType.TRY_HARDER, true);
  lector.setHints(pistas);
  return lector.decode(mapa).getText();
}

const vistos = new Set<string>();
for (const codigo of CODIGOS) {
  const simbolo = codificarCode128(codigo);
  const propio = decodificarCode128(simbolo.bits);
  const externo = leerConZxing(simbolo.bits);
  if (propio !== codigo || externo !== codigo) {
    throw new Error(`${codigo} se leyó como ${propio} / ${externo}`);
  }
  if (vistos.has(simbolo.bits)) throw new Error(`${codigo} repite el dibujo de otra unidad`);
  vistos.add(simbolo.bits);
  if (!simbolo.bits.startsWith('0'.repeat(10)) || !simbolo.bits.endsWith('0'.repeat(10))) {
    throw new Error(`${codigo} no conserva la zona muda`);
  }
}

console.log(`code128-ok ${CODIGOS.length}`);
