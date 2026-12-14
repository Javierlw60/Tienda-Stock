/**
 * Extracción de características visuales — sin dependencias externas.
 *
 * Combina:
 *  1. pHash DCT (estructura/forma) — complementario, no único mecanismo.
 *  2. Histograma HSV (color) — robusto a cambios de iluminación.
 *  3. Momentos de color (media/desvío) — descriptor compacto de paleta.
 *  4. Histograma de gradientes (textura/bordes) — diferencia estampados.
 *  5. Colores dominantes — para presentación al comerciante.
 *
 * El ranking usa esas piezas por separado. No se guarda un vector combinado:
 * duplicaba los mismos datos y no entraba en la similitud.
 */

import type {
  CaracteristicasVisuales,
  HashPerceptual,
  HistogramaColor,
  HistogramaGradientes,
  ImagenNormalizada,
  MomentosColor,
  Resultado,
} from './types';
import { FORMATO_DESCRIPTOR } from './types';
import { aEscalaDeGrises } from './preprocess';
import { calcularDescriptorLayout } from './layout';
import { estimarMascara } from './segmento';

export const VERSION_EXTRACTOR = 'motor-visual/2.2.0';

/** Bits reales del pHash: la submatriz 8×8 sin la componente continua. */
export const BITS_PHASH = 63;

const BIN_H = 12; // tono
const BIN_S = 6; // saturación
const BIN_V = 6; // brillo
const BIN_GRAD = 8; // orientaciones de gradiente
const BIN_ENERGIA = 4; // variación local de la tela

// ─── pHash (DCT 8x8 sobre 32x32 gris) ─────────────────────────────

export function calcularPHash(img: ImagenNormalizada, mascara?: Uint8Array | null): HashPerceptual {
  const gris = aEscalaDeGrises(img);
  if (mascara) {
    let suma = 0;
    let cuenta = 0;
    for (let i = 0; i < mascara.length; i++) {
      if (!mascara[i]) continue;
      suma += gris[i];
      cuenta++;
    }
    const media = cuenta > 0 ? suma / cuenta : 128;
    for (let i = 0; i < mascara.length; i++) if (!mascara[i]) gris[i] = media;
  }
  // Reducir a 32x32 por promedio de bloques
  const N = 32;
  const bloque = new Float32Array(N * N);
  const relX = img.width / N;
  const relY = img.height / N;
  for (let y = 0; y < N; y++) {
    const sy = Math.min(img.height - 1, Math.floor(y * relY));
    for (let x = 0; x < N; x++) {
      const sx = Math.min(img.width - 1, Math.floor(x * relX));
      bloque[y * N + x] = gris[sy * img.width + sx];
    }
  }

  // DCT 2D (separable: filas y columnas)
  const dct = dct2D(bloque, N);

  // Submatriz 8×8 de baja frecuencia, sin la componente continua: 63 bits.
  const coef: number[] = [];
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      if (x === 0 && y === 0) continue;
      coef.push(dct[y * N + x]);
    }

  // Mediana → bits
  const sorted = [...coef].sort((a, b) => a - b);
  const mediana = sorted[Math.floor(sorted.length / 2)];

  let hash = 0n;
  for (const c of coef) {
    hash <<= 1n;
    if (c > mediana) hash |= 1n;
  }
  return hash;
}

function dct2D(bloque: Float32Array, N: number): Float32Array {
  const temp = new Float32Array(N * N);
  const out = new Float32Array(N * N);
  const cosTable = new Float32Array(N * N);
  for (let u = 0; u < N; u++)
    for (let t = 0; t < N; t++)
      cosTable[u * N + t] = Math.cos(((2 * t + 1) * u * Math.PI) / (2 * N));

  // Filas
  for (let y = 0; y < N; y++)
    for (let u = 0; u < N; u++) {
      let sum = 0;
      for (let t = 0; t < N; t++) sum += bloque[y * N + t] * cosTable[u * N + t];
      temp[y * N + u] = sum;
    }
  // Columnas
  for (let x = 0; x < N; x++)
    for (let v = 0; v < N; v++) {
      let sum = 0;
      for (let t = 0; t < N; t++) sum += temp[t * N + x] * cosTable[v * N + t];
      out[v * N + x] = sum;
    }
  return out;
}

export function distanciaHamming(a: bigint, b: bigint): number {
  let x = a ^ b;
  let count = 0;
  while (x) {
    count += Number(x & 1n);
    x >>= 1n;
  }
  return count;
}

// ─── Histograma HSV ────────────────────────────────────────────────

export function calcularHistogramaColor(img: ImagenNormalizada, mascara?: Uint8Array | null): HistogramaColor {
  const { pixels } = img;
  const binsH = new Float32Array(BIN_H);
  const binsS = new Float32Array(BIN_S);
  const binsV = new Float32Array(BIN_V);
  let total = 0;

  for (let i = 0, p = 0; i < pixels.length; i += 4, p++) {
    if (mascara && !mascara[p]) continue;
    total++;
    const [h, s, v] = rgbAHsv(pixels[i], pixels[i + 1], pixels[i + 2]);
    binsH[Math.min(BIN_H - 1, Math.floor(h * BIN_H))]++;
    binsS[Math.min(BIN_S - 1, Math.floor(s * BIN_S))]++;
    binsV[Math.min(BIN_V - 1, Math.floor(v * BIN_V))]++;
  }
  normalizar(binsH, total);
  normalizar(binsS, total);
  normalizar(binsV, total);
  return { binsH, binsS, binsV };
}

function rgbAHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
    if (h < 0) h += 1;
  }
  return [h, max === 0 ? 0 : d / max, max];
}

function normalizar(bins: Float32Array, total: number): void {
  if (total === 0) return;
  for (let i = 0; i < bins.length; i++) bins[i] /= total;
}

// ─── Momentos de color ─────────────────────────────────────────────

export function calcularMomentosColor(img: ImagenNormalizada, mascara?: Uint8Array | null): MomentosColor {
  const { pixels } = img;
  let n = 0;
  let sr = 0, sg = 0, sb = 0;
  for (let i = 0, p = 0; i < pixels.length; i += 4, p++) {
    if (mascara && !mascara[p]) continue;
    n++;
    sr += pixels[i];
    sg += pixels[i + 1];
    sb += pixels[i + 2];
  }
  if (n === 0) n = 1;
  const mediaR = sr / n, mediaG = sg / n, mediaB = sb / n;
  let vr = 0, vg = 0, vb = 0;
  for (let i = 0, p = 0; i < pixels.length; i += 4, p++) {
    if (mascara && !mascara[p]) continue;
    vr += (pixels[i] - mediaR) ** 2;
    vg += (pixels[i + 1] - mediaG) ** 2;
    vb += (pixels[i + 2] - mediaB) ** 2;
  }
  return {
    mediaR: mediaR / 255, mediaG: mediaG / 255, mediaB: mediaB / 255,
    desvioR: Math.sqrt(vr / n) / 255,
    desvioG: Math.sqrt(vg / n) / 255,
    desvioB: Math.sqrt(vb / n) / 255,
  };
}

// ─── Histograma de gradientes ──────────────────────────────────────

export function calcularHistogramaGradientes(
  img: ImagenNormalizada,
  mascara?: Uint8Array | null,
): HistogramaGradientes {
  const gris = aEscalaDeGrises(img);
  const { width: w, height: h } = img;
  const bins = new Float32Array(BIN_GRAD + BIN_ENERGIA);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (mascara && (!mascara[i] || !mascara[i - 1] || !mascara[i + 1] || !mascara[i - w] || !mascara[i + w])) continue;
      const gx = gris[i + 1] - gris[i - 1];
      const gy = gris[i + w] - gris[i - w];
      const mag = Math.sqrt(gx * gx + gy * gy);
      if (mag < 8) continue; // ignorar ruido plano
      let ang = Math.atan2(gy, gx); // -π..π
      if (ang < 0) ang += Math.PI; // 0..π (sin signo)
      const bin = Math.min(BIN_GRAD - 1, Math.floor((ang / Math.PI) * BIN_GRAD));
      bins[bin] += mag;
    }
  }
  let suma = 0;
  for (let i = 0; i < BIN_GRAD; i++) suma += bins[i];
  if (suma > 0) {
    for (let i = 0; i < BIN_GRAD; i++) bins[i] /= suma;
  }

  const lado = Math.max(8, Math.floor(Math.min(w, h) / 16));
  for (let y0 = 0; y0 < h; y0 += lado) {
    for (let x0 = 0; x0 < w; x0 += lado) {
      let sumaGris = 0;
      let cuenta = 0;
      const y1 = Math.min(h, y0 + lado);
      const x1 = Math.min(w, x0 + lado);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * w + x;
          if (mascara && !mascara[i]) continue;
          sumaGris += gris[i];
          cuenta++;
        }
      }
      if (cuenta < (lado * lado) / 5) continue;
      const media = sumaGris / cuenta;
      let variacion = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * w + x;
          if (mascara && !mascara[i]) continue;
          variacion += (gris[i] - media) ** 2;
        }
      }
      const desvio = Math.sqrt(variacion / cuenta);
      const clase = desvio < 8 ? 0 : desvio < 18 ? 1 : desvio < 35 ? 2 : 3;
      bins[BIN_GRAD + clase]++;
    }
  }
  let bloques = 0;
  for (let i = 0; i < BIN_ENERGIA; i++) bloques += bins[BIN_GRAD + i];
  if (bloques > 0) {
    for (let i = 0; i < BIN_ENERGIA; i++) bins[BIN_GRAD + i] /= bloques;
  }
  return { bins };
}

// ─── Colores dominantes (cuantización simple) ──────────────────────

export function calcularColoresDominantes(
  img: ImagenNormalizada,
  cantidad = 3,
  mascara?: Uint8Array | null,
): string[] {
  const { pixels } = img;
  const conteo = new Map<number, number>();
  for (let i = 0, p = 0; i < pixels.length; i += 4, p++) {
    if (mascara && !mascara[p]) continue;
    // Cuantizar a 4 bits por canal → 12 bits
    const key =
      ((pixels[i] >> 4) << 8) | ((pixels[i + 1] >> 4) << 4) | (pixels[i + 2] >> 4);
    conteo.set(key, (conteo.get(key) ?? 0) + 1);
  }
  return [...conteo.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, cantidad)
    .map(([key]) => {
      const r = ((key >> 8) & 0xf) * 17;
      const g = ((key >> 4) & 0xf) * 17;
      const b = (key & 0xf) * 17;
      return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
    });
}

// ─── Extracción completa ───────────────────────────────────────────

export function extraerCaracteristicas(
  img: ImagenNormalizada
): Resultado<CaracteristicasVisuales> {
  try {
    if (img.width < 8 || img.height < 8) {
      return {
        ok: false,
        error: {
          codigo: 'DIMENSION_INVALIDA',
          detalle: `Imagen demasiado pequeña: ${img.width}x${img.height}, mínimo 8x8`,
        },
      };
    }
    if (img.pixels.length !== img.width * img.height * 4) {
      return {
        ok: false,
        error: {
          codigo: 'DIMENSION_INVALIDA',
          detalle:
            `Buffer inconsistente: ${img.pixels.length} bytes para ` +
            `${img.width}x${img.height} (se esperaban ${img.width * img.height * 4})`,
        },
      };
    }

    const mascara = estimarMascara(img);
    const hash = calcularPHash(img, mascara);
    const histogramaColor = calcularHistogramaColor(img, mascara);
    const momentosColor = calcularMomentosColor(img, mascara);
    const histogramaGradientes = calcularHistogramaGradientes(img, mascara);
    const coloresDominantes = calcularColoresDominantes(img, 3, mascara);
    const layout = calcularDescriptorLayout(img, mascara);

    return {
      ok: true,
      valor: {
        version: VERSION_EXTRACTOR,
        formatoVersion: FORMATO_DESCRIPTOR,
        hash,
        histogramaColor,
        momentosColor,
        histogramaGradientes,
        layout,
        coloresDominantes,
      },
    };
  } catch (e) {
    return {
      ok: false,
      error: {
        codigo: 'PROCESAMIENTO_FALLIDO',
        detalle: e instanceof Error ? e.message : 'Error desconocido',
      },
    };
  }
}
