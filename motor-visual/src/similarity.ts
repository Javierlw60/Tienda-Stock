/**
 * Similitud entre características visuales.
 *
 * IMPORTANTE: los scores son medidas de similitud, NO probabilidades de acierto.
 * No están calibradas estadísticamente. Se presentan al comerciante como
 * indicadores para confirmar manualmente, nunca como certeza automática.
 */

import type {
  CaracteristicasVisuales,
  ConfigMotor,
  DesgloseSimilitud,
} from './types';
import { BITS_PHASH, distanciaHamming } from './features';
import { similitudLayout } from './layout';

/** Similitud de hash: 1 - hamming / bits reales (63). */
export function similitudHash(
  a: CaracteristicasVisuales,
  b: CaracteristicasVisuales
): number {
  return 1 - distanciaHamming(a.hash, b.hash) / BITS_PHASH;
}

/** Similitud de histogramas HSV: intersección promediada (0..1). */
export function similitudColor(
  a: CaracteristicasVisuales,
  b: CaracteristicasVisuales
): number {
  const interseccion = (x: Float32Array, y: Float32Array): number => {
    let suma = 0;
    for (let i = 0; i < x.length; i++) suma += Math.min(x[i], y[i]);
    return suma;
  };
  const sH = interseccion(a.histogramaColor.binsH, b.histogramaColor.binsH);
  const sS = interseccion(a.histogramaColor.binsS, b.histogramaColor.binsS);
  const sV = interseccion(a.histogramaColor.binsV, b.histogramaColor.binsV);
  return (sH + sS + sV) / 3;
}

function interseccion(x: Float32Array, y: Float32Array, desde: number, hasta: number): number {
  let suma = 0;
  let ax = 0;
  let ay = 0;
  for (let i = desde; i < hasta; i++) {
    suma += Math.min(x[i], y[i]);
    ax += x[i];
    ay += y[i];
  }
  if (ax === 0 && ay === 0) return 1;
  if (ax === 0 || ay === 0) return 0;
  return suma;
}

/**
 * Textura: intersección de orientaciones y de la variación por bloque.
 * El coseno de las orientaciones se saturaba cerca de 1 en cualquier tela
 * arrugada fotografiada en una habitación.
 */
export function similitudGradientes(
  a: CaracteristicasVisuales,
  b: CaracteristicasVisuales
): number {
  const x = a.histogramaGradientes.bins;
  const y = b.histogramaGradientes.bins;
  if (x.length < 12 || y.length < 12) return 0;
  const orientacion = interseccion(x, y, 0, 8);
  const energia = interseccion(x, y, 8, 12);
  return (orientacion + energia) / 2;
}

/**
 * Paleta: distancia euclídea de las medias RGB, sobre negro contra blanco.
 * Antes se dividía por sqrt(6), incluyendo desvíos, y dos fotos distintas de
 * un cuarto quedaban por encima de 0,90.
 */
export function similitudMomentos(
  a: CaracteristicasVisuales,
  b: CaracteristicasVisuales
): number {
  const ma = a.momentosColor;
  const mb = b.momentosColor;
  const d = Math.sqrt(
    (ma.mediaR - mb.mediaR) ** 2 +
    (ma.mediaG - mb.mediaG) ** 2 +
    (ma.mediaB - mb.mediaB) ** 2
  );
  return Math.max(0, 1 - d / Math.sqrt(3));
}

/** Score combinado ponderado + desglose completo. */
export function calcularSimilitud(
  a: CaracteristicasVisuales,
  b: CaracteristicasVisuales,
  pesos: ConfigMotor['pesos']
): DesgloseSimilitud {
  const scoreHash = similitudHash(a, b);
  const scoreColor = similitudColor(a, b);
  const scoreGradientes = similitudGradientes(a, b);
  const scoreMomentos = similitudMomentos(a, b);
  const scoreLayout = similitudLayout(a.layout, b.layout);

  const totalPesos =
    pesos.hash + pesos.color + pesos.gradientes + pesos.momentos + pesos.layout;
  const score =
    (pesos.hash * scoreHash +
      pesos.color * scoreColor +
      pesos.gradientes * scoreGradientes +
      pesos.momentos * scoreMomentos +
      pesos.layout * scoreLayout) /
    (totalPesos || 1);

  return { score, scoreHash, scoreColor, scoreGradientes, scoreMomentos, scoreLayout };
}
