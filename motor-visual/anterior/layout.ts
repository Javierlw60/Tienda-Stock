/**
 * Descriptor de layout espacial 3×3 — implementación canónica.
 *
 * Divide la imagen normalizada en una grilla de 3×3 y resume cada celda con su
 * media de color (R, G, B en 0..1). Eso produce un vector de 9 × 3 = 27 números
 * normalizados por norma L2. La comparación entre dos descriptores de layout es
 * similitud coseno recortada a 0..1.
 *
 * POR QUÉ EXISTE: los descriptores globales (histograma, momentos) describen
 * "qué colores hay" pero no "dónde están". El layout captura distribución
 * espacial gruesa (prenda centrada, cuello arriba, fondo alrededor), lo que
 * ayuda a separar prendas de color similar con distinto modelo.
 *
 * POR QUÉ SOLO COLOR POR CELDA (evidencia): se prototipó una variante con
 * magnitud de gradiente por celda (36 dims) y otra "Δcolor" (color relativo a
 * la media global). Medidas sobre el dataset real (7 fotos), variante RGB pura:
 *   - RGB 27 dims:        Top-1 2/2, Top-3 2/2
 *   - RGB + gradiente:    Top-1 1/2, Top-3 2/2
 *   - Δcolor + gradiente: empeora la robustez de fondo (0.52 vs 0.80 sintético)
 * Por eso la implementación canónica es RGB puro. Detalle en
 * EVALUACION-MOTOR-VISUAL.md §12.
 *
 * LIMITACIONES CONOCIDAS (documentadas, no ocultas):
 *  - Sensible a desplazamientos grandes de la prenda y a doblada vs colgada.
 *  - Es un descriptor grueso: no sustituye a la revisión humana.
 *  - Los pesos que lo usan en el score combinado son PROVISIONALES.
 */

import type { DescriptorLayout, ImagenNormalizada } from '../src/types';

/** Lado de la grilla (3×3 = 9 celdas). */
export const LADO_GRILLA = 3;

/** Dimensiones por celda: mediaR, mediaG, mediaB. */
export const DIMS_POR_CELDA = 3;

/** Dimensión total del descriptor de layout. */
export const DIMS_LAYOUT = LADO_GRILLA * LADO_GRILLA * DIMS_POR_CELDA;

/**
 * Calcula el descriptor de layout 3×3 de una imagen normalizada.
 * Devuelve un Float32Array de DIMS_LAYOUT valores normalizados por norma L2.
 */
export function calcularDescriptorLayout(img: ImagenNormalizada): DescriptorLayout {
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

      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = (y * width + x) * 4;
          sr += pixels[i];
          sg += pixels[i + 1];
          sb += pixels[i + 2];
          n++;
        }
      }

      const base = (cy * LADO_GRILLA + cx) * DIMS_POR_CELDA;
      const inv = n > 0 ? 1 / n : 0;
      celdas[base] = (sr * inv) / 255;
      celdas[base + 1] = (sg * inv) / 255;
      celdas[base + 2] = (sb * inv) / 255;
    }
  }

  normalizarL2(celdas);
  return { celdas };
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
 * Similitud coseno entre dos descriptores de layout, recortada a 0..1.
 * Devuelve 0 si algún descriptor está vacío.
 */
export function similitudLayout(a: DescriptorLayout, b: DescriptorLayout): number {
  const x = a.celdas;
  const y = b.celdas;
  if (!x || !y || x.length === 0 || x.length !== y.length) return 0;
  let dot = 0, nx = 0, ny = 0;
  for (let i = 0; i < x.length; i++) {
    dot += x[i] * y[i];
    nx += x[i] * x[i];
    ny += y[i] * y[i];
  }
  if (nx === 0 && ny === 0) return 1; // descriptores vacíos idénticos
  if (nx === 0 || ny === 0) return 0;
  return Math.max(0, Math.min(1, dot / (Math.sqrt(nx) * Math.sqrt(ny))));
}
