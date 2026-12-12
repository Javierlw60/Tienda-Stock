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
 * El descriptor combinado es un vector normalizado para similitud coseno.
 */

             
                          
                 
                  
                       
                    
                
            
                    
import { FORMATO_DESCRIPTOR } from './types.js';
import { aEscalaDeGrises } from './preprocess.js';
import { calcularDescriptorLayout, normalizarL2 } from './layout.js';

export const VERSION_EXTRACTOR = 'motor-visual/2.0.0';

const BIN_H = 12; // tono
const BIN_S = 6; // saturación
const BIN_V = 6; // brillo
const BIN_GRAD = 8; // orientaciones de gradiente

// ─── pHash (DCT 8x8 sobre 32x32 gris) ─────────────────────────────

export function calcularPHash(img                   )                 {
  const gris = aEscalaDeGrises(img);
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

  // Tomar submatriz 8x8 (baja frecuencia), descartar DC (0,0)
  const coef           = [];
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

function dct2D(bloque              , N        )               {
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

export function distanciaHamming(a        , b        )         {
  let x = a ^ b;
  let count = 0;
  while (x) {
    count += Number(x & 1n);
    x >>= 1n;
  }
  return count;
}

// ─── Histograma HSV ────────────────────────────────────────────────

export function calcularHistogramaColor(img                   )                  {
  const { pixels } = img;
  const binsH = new Float32Array(BIN_H);
  const binsS = new Float32Array(BIN_S);
  const binsV = new Float32Array(BIN_V);
  const total = pixels.length / 4;

  for (let i = 0; i < pixels.length; i += 4) {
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

function rgbAHsv(r        , g        , b        )                           {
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

function normalizar(bins              , total        )       {
  if (total === 0) return;
  for (let i = 0; i < bins.length; i++) bins[i] /= total;
}

// ─── Momentos de color ─────────────────────────────────────────────

export function calcularMomentosColor(img                   )                {
  const { pixels } = img;
  const n = pixels.length / 4;
  let sr = 0, sg = 0, sb = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    sr += pixels[i];
    sg += pixels[i + 1];
    sb += pixels[i + 2];
  }
  const mediaR = sr / n, mediaG = sg / n, mediaB = sb / n;
  let vr = 0, vg = 0, vb = 0;
  for (let i = 0; i < pixels.length; i += 4) {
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
  img                   
)                       {
  const gris = aEscalaDeGrises(img);
  const { width: w, height: h } = img;
  const bins = new Float32Array(BIN_GRAD);

  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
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
  const suma = bins.reduce((a, b) => a + b, 0);
  if (suma > 0) normalizar(bins, suma);
  return { bins };
}

// ─── Colores dominantes (cuantización simple) ──────────────────────

export function calcularColoresDominantes(
  img                   ,
  cantidad = 3
)           {
  const { pixels } = img;
  const conteo = new Map                ();
  for (let i = 0; i < pixels.length; i += 4) {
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

// ─── Descriptor combinado ──────────────────────────────────────────

function construirDescriptor(
  hist                 ,
  grad                      ,
  mom               ,
  layoutCeldas              
)               {
  /**
   * Vector combinado: bloques de histograma HSV, gradientes, momentos y layout.
   * Cada bloque se normaliza por norma L2 antes de concatenar, para que ningún
   * bloque domine por mera escala; el vector final se vuelve a normalizar.
   */
  const bloqueHist = Float32Array.from([
    ...hist.binsH, ...hist.binsS, ...hist.binsV,
  ]);
  const bloqueGrad = Float32Array.from([...grad.bins]);
  const bloqueMom = Float32Array.from([
    mom.mediaR, mom.mediaG, mom.mediaB,
    mom.desvioR, mom.desvioG, mom.desvioB,
  ]);
  const bloqueLayout = Float32Array.from(layoutCeldas);

  normalizarL2(bloqueHist);
  normalizarL2(bloqueGrad);
  normalizarL2(bloqueMom);
  normalizarL2(bloqueLayout);

  const vec = new Float32Array(
    bloqueHist.length + bloqueGrad.length + bloqueMom.length + bloqueLayout.length
  );
  let off = 0;
  for (const bloque of [bloqueHist, bloqueGrad, bloqueMom, bloqueLayout]) {
    vec.set(bloque, off);
    off += bloque.length;
  }
  normalizarL2(vec);
  return vec;
}

// ─── Extracción completa ───────────────────────────────────────────

export function extraerCaracteristicas(
  img                   
)                                     {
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

    const hash = calcularPHash(img);
    const histogramaColor = calcularHistogramaColor(img);
    const momentosColor = calcularMomentosColor(img);
    const histogramaGradientes = calcularHistogramaGradientes(img);
    const coloresDominantes = calcularColoresDominantes(img);
    const layout = calcularDescriptorLayout(img);
    const descriptor = construirDescriptor(
      histogramaColor,
      histogramaGradientes,
      momentosColor,
      layout.celdas
    );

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
        descriptor,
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
