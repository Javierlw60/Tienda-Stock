/**
 * Descriptor de layout espacial 3×3 — implementación canónica.
 *
 * Divide la imagen normalizada en una grilla de 3×3 y resume cada celda con:
 *   - media de color (R, G, B en 0..1)
 *   - magnitud media de gradiente (textura local, 0..1)
 *
 * Eso produce un vector de 9 celdas × 4 dimensiones = 36 números, que se
 * normaliza por norma L2. La comparación entre dos descriptores de layout es
 * similitud coseno recortada a 0..1.
 *
 * POR QUÉ EXISTE: los descriptores globales (histograma, momentos) describen
 * "qué colores hay" pero no "dónde están". El layout captura distribución
 * espacial gruesa (prenda centrada, cuello arriba, bolsillos abajo), lo que
 * ayuda a separar prendas de color similar con distinto modelo y a tolerar
 * cambios de fondo cuando la prenda mantiene su posición.
 *
 * LIMITACIONES CONOCIDAS (documentadas, no ocultas):
 *  - Es sensible a desplazamientos grandes de la prenda dentro del encuadre y
 *    a prendas dobladas vs colgadas (la distribución espacial cambia).
 *  - Es un descriptor grueso: no sustituye a la revisión humana.
 *  - Los pesos que lo usan en el score combinado son PROVISIONALES.
 */

import type { DescriptorLayout, ImagenNormalizada } from './types';
import { aEscalaDeGrises } from './preprocess';

/** Lado de la grilla (3×3 = 9 celdas). */
export const LADO_GRILLA = 3;

/** Dimensiones por celda: mediaR, mediaG, mediaB, magnitudGradiente. */
export const DIMS_POR_CELDA = 4;

/** Dimensión total del descriptor de layout. */
export const DIMS_LAYOUT = LADO_GRILLA * LADO_GRILLA * DIMS_POR_CELDA;

/**
 * Calcula el descriptor de layout 3×3 de una imagen normalizada.
 * Devuelve un Float32Array de DIMS_LAYOUT valores normalizados por norma L2.
 */
export function calcularDescriptorLayout(img: ImagenNormalizada): DescriptorLayout {
  const { pixels, width, height } = img;
  const gris = aEscalaDeGrises(img);
  const celdas = new Float32Array(DIMS_LAYOUT);

  const anchoCelda = Math.max(1, Math.floor(width / LADO_GRILLA));
  const altoCelda = Math.max(1, Math.floor(height / LADO_GRILLA));

  for (let cy = 0; cy < LADO_GRILLA; cy++) {
    for (let cx = 0; cx < LADO_GRILLA; cx++) {
      const x0 = cx * anchoCelda;
      const y0 = cy * altoCelda;
      const x1 = cx === LADO_GRILLA - 1 ? width : (cx + 1) * anchoCelda;
      const y1 = cy === LADO_GRILLA - 1 ? height : (cy + 1) * altoCelda;

      let sr = 0, sg = 0, sb = 0, sGrad = 0, n = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * width + x;
          sr += pixels[i * 4];
          sg += pixels[i * 4 + 1];
          sb += pixels[i * 4 + 2];

          // Magnitud de gradiente central (bordes internos de la imagen).
          if (x > 0 && x < width - 1 && y > 0 && y < height - 1) {
            const gx = gris[i + 1] - gris[i - 1];
            const gy = gris[i + width] - gris[i - width];
            sGrad += Math.sqrt(gx * gx + gy * gy);
          }
          n++;
        }
      }

      const base = (cy * LADO_GRILLA + cx) * DIMS_POR_CELDA;
      const inv = n > 0 ? 1 / n : 0;
      celdas[base] = (sr * inv) / 255;
      celdas[base + 1] = (sg * inv) / 255;
      celdas[base + 2] = (sb * inv) / 255;
      // La magnitud de gradiente se acota a 0..1 (255 es el máximo teórico).
      celdas[base + 3] = Math.min(1, (sGrad * inv) / 255);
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
