/**
 * Similitud entre características visuales.
 *
 * IMPORTANTE: los scores son medidas de similitud, NO probabilidades de acierto.
 * No están calibradas estadísticamente. Se presentan al comerciante como
 * indicadores para confirmar manualmente, nunca como certeza automática.
 */

             
                          
              
                    
                    
import { BITS_PHASH, distanciaHamming } from './features.js';
import { similitudLayout } from './layout.js';

/** Similitud de hash: 1 - hamming / bits reales (63). */
export function similitudHash(
  a                         ,
  b                         
)         {
  return 1 - distanciaHamming(a.hash, b.hash) / BITS_PHASH;
}

/** Similitud de histogramas HSV: intersección promediada (0..1). */
export function similitudColor(
  a                         ,
  b                         
)         {
  const interseccion = (x              , y              )         => {
    let suma = 0;
    for (let i = 0; i < x.length; i++) suma += Math.min(x[i], y[i]);
    return suma;
  };
  const sH = interseccion(a.histogramaColor.binsH, b.histogramaColor.binsH);
  const sS = interseccion(a.histogramaColor.binsS, b.histogramaColor.binsS);
  const sV = interseccion(a.histogramaColor.binsV, b.histogramaColor.binsV);
  return (sH + sS + sV) / 3;
}

/** Similitud de gradientes: coseno (0..1). */
export function similitudGradientes(
  a                         ,
  b                         
)         {
  const x = a.histogramaGradientes.bins;
  const y = b.histogramaGradientes.bins;
  let dot = 0, nx = 0, ny = 0;
  for (let i = 0; i < x.length; i++) {
    dot += x[i] * y[i];
    nx += x[i] * x[i];
    ny += y[i] * y[i];
  }
  if (nx === 0 && ny === 0) return 1; // ambos sin textura: idénticos
  if (nx === 0 || ny === 0) return 0; // uno sin textura y el otro no
  return dot / (Math.sqrt(nx) * Math.sqrt(ny));
}

/** Similitud de momentos: inverso de distancia euclídea normalizada. */
export function similitudMomentos(
  a                         ,
  b                         
)         {
  const ma = a.momentosColor;
  const mb = b.momentosColor;
  const d = Math.sqrt(
    (ma.mediaR - mb.mediaR) ** 2 +
    (ma.mediaG - mb.mediaG) ** 2 +
    (ma.mediaB - mb.mediaB) ** 2 +
    (ma.desvioR - mb.desvioR) ** 2 +
    (ma.desvioG - mb.desvioG) ** 2 +
    (ma.desvioB - mb.desvioB) ** 2
  );
  // Distancia máxima posible ≈ sqrt(6); se mapea a 0..1
  return Math.max(0, 1 - d / Math.sqrt(6));
}

/** Score combinado ponderado + desglose completo. */
export function calcularSimilitud(
  a                         ,
  b                         ,
  pesos                      
)                    {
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
