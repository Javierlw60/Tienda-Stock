/**
 * Descriptor de layout espacial 3×3 — implementación canónica.
 *
 * Divide la imagen normalizada en una grilla de 3×3. Cada celda guarda la media
 * RGB de la prenda y la fracción ocupada. No se normaliza por norma L2: el
 * coseno de esas medias acercaba prendas de distinto color cuando el encuadre
 * era parecido. La comparación es por celda, en tono, saturación y brillo, y
 * una celda vacía contra una ocupada cuenta como diferencia de forma.
 *
 * POR QUÉ EXISTE: los descriptores globales (histograma, momentos) describen
 * "qué colores hay" pero no "dónde están". El layout captura distribución
 * espacial gruesa (prenda centrada, cuello arriba, fondo alrededor), lo que
 * ayuda a separar prendas de color similar con distinto modelo.
 *
 * La ocupación entra en la comparación. Dos celdas del mismo color y distinta
 * cobertura (remera ancha contra pantalón) no cuentan como estructura idéntica.
 * Un prototipo anterior sumaba gradiente por celda y empeoraba el fondo; ese
 * experimento sigue en EVALUACION-MOTOR-VISUAL.md §12 y no se reintrodujo.
 *
 * LIMITACIONES CONOCIDAS (documentadas, no ocultas):
 *  - Sensible a desplazamientos grandes de la prenda y a doblada vs colgada.
 *  - Es un descriptor grueso: no sustituye a la revisión humana.
 *  - Los pesos que lo usan en el score combinado son PROVISIONALES.
 */

import type { DescriptorLayout, ImagenNormalizada } from './types';

/** Lado de la grilla (3×3 = 9 celdas). */
export const LADO_GRILLA = 3;

/** Dimensiones por celda: mediaR, mediaG, mediaB, ocupación. */
export const DIMS_POR_CELDA = 4;

/** Dimensión total del descriptor de layout. */
export const DIMS_LAYOUT = LADO_GRILLA * LADO_GRILLA * DIMS_POR_CELDA;

/**
 * Calcula el descriptor de layout 3×3 de una imagen normalizada.
 * Devuelve un Float32Array de DIMS_LAYOUT. Las medias quedan en 0..1 y no se
 * normalizan por norma L2.
 */
export function calcularDescriptorLayout(img: ImagenNormalizada, mascara?: Uint8Array | null): DescriptorLayout {
  const { pixels, width, height } = img;
  const celdas = new Float32Array(DIMS_LAYOUT);

  const anchoCelda = Math.max(1, Math.floor(width / LADO_GRILLA));
  const altoCelda = Math.max(1, Math.floor(height / LADO_GRILLA));

  for (let cy = 0; cy < LADO_GRILLA; cy++) {
    for (let cx = 0; cx < LADO_GRILLA; cx++) {
      const x0 = cx * anchoCelda;
      const y0 = cy * altoCelda;
      const x1 = cx === LADO_GRILLA - 1 ? width : (cx + 1) * anchoCelda;
      const y1 = cy === LADO_GRILLA - 1 ? height : (cy + 1) * altoCelda;

      let sr = 0, sg = 0, sb = 0, prenda = 0, area = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const p = y * width + x;
          area++;
          if (mascara && !mascara[p]) continue;
          const i = p * 4;
          sr += pixels[i];
          sg += pixels[i + 1];
          sb += pixels[i + 2];
          prenda++;
        }
      }

      const base = (cy * LADO_GRILLA + cx) * DIMS_POR_CELDA;
      if (prenda === 0 || area === 0) continue;
      const inv = 1 / prenda;
      celdas[base] = (sr * inv) / 255;
      celdas[base + 1] = (sg * inv) / 255;
      celdas[base + 2] = (sb * inv) / 255;
      celdas[base + 3] = prenda / area;
    }
  }

  return { celdas };
}

function simCelda(ar: number, ag: number, ab: number, br: number, bg: number, bb: number): number {
  const hsv = (r: number, g: number, b: number): [number, number, number] => {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d > 0) {
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
      if (h < 0) h += 1;
    }
    return [h, max === 0 ? 0 : d / max, max];
  };
  const [h1, s1, v1] = hsv(ar, ag, ab);
  const [h2, s2, v2] = hsv(br, bg, bb);
  const dh = Math.min(Math.abs(h1 - h2), 1 - Math.abs(h1 - h2));
  const pesoTono = Math.min(s1, s2);
  const diferencia = (pesoTono * dh * 2 + Math.abs(s1 - s2) + 0.5 * Math.abs(v1 - v2)) / (pesoTono + 1.5);
  return 1 - Math.min(1, diferencia);
}

/** Normalización de descriptor: norma L2 a 1 (in-place). */
export function normalizarL2(vec: Float32Array): void {
  let suma = 0;
  for (let i = 0; i < vec.length; i++) suma += vec[i] * vec[i];
  const norma = Math.sqrt(suma);
  if (norma > 0) {
    for (let i = 0; i < vec.length; i++) vec[i] /= norma;
  }
}

/**
 * Compara celdas por color y por ocupación. Un desacuerdo grande de silueta
 * baja el resultado. Devuelve 0 si algún descriptor está vacío.
 */
export function similitudLayout(a: DescriptorLayout, b: DescriptorLayout): number {
  const x = a.celdas;
  const y = b.celdas;
  if (!x || !y || x.length === 0 || x.length !== y.length || x.length % DIMS_POR_CELDA !== 0) return 0;
  let suma = 0;
  let celdas = 0;
  let diffOcc = 0;
  for (let i = 0; i < x.length; i += DIMS_POR_CELDA) {
    const occA = x[i + 3];
    const occB = y[i + 3];
    const vaciaA = occA < 0.08;
    const vaciaB = occB < 0.08;
    if (vaciaA && vaciaB) continue;
    celdas++;
    const forma = 1 - Math.min(1, Math.abs(occA - occB) / 0.28);
    const color = vaciaA || vaciaB ? 0 : simCelda(x[i], x[i + 1], x[i + 2], y[i], y[i + 1], y[i + 2]);
    suma += color * 0.5 + forma * 0.5;
    diffOcc += Math.abs(occA - occB);
  }
  if (celdas === 0) return 0;
  const media = suma / celdas;
  const desacuerdo = diffOcc / celdas;
  return media * (1 - Math.min(0.35, desacuerdo * 0.45));
}
