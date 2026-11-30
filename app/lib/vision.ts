// ============================================================
// Motor de identificación visual — Fase 2
// Híbrido en 3 niveles (ver PLAN.md §2.1):
//   Nivel 1: hash perceptual (dHash 64 bits) → misma foto, match instantáneo
//   Nivel 2: similitud de color (histograma) → mismo ángulo distinta luz
//   Nivel 3: fallback humano → top-3 candidatos para confirmación
// El matching es SOBRE EL CATÁLOGO DEL MISMO TENIEMPO (aislamiento).
// ============================================================

export interface Candidato {
  piezaId: string;
  codigo: number;
  nombreGenerico: string;
  fotoUrl: string | null;
  score: number; // 0..1, mayor = más parecida
}

export interface ResultadoMatching {
  confianza: 'alta' | 'media' | 'baja';
  matchDirecto: Candidato | null;
  alternativas: Candidato[]; // top-3 para confirmación humana
  sugerencia: 'vincular' | 'confirmar' | 'crear_nueva';
}

// ---------- Nivel 1: dHash (difference hash) ----------
// Escala a 9x8 en escala de grises, compara píxeles vecinos → 64 bits.
// Implementado sobre ImageData (canvas del navegador): la imagen no sale
// del dispositivo para el matching.

export function dHash(imageData: ImageData): bigint {
  const W = 9;
  const H = 8;
  const grises = new Array<number>(W * H);
  const { data, width, height } = imageData;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = Math.floor((x * width) / W);
      const py = Math.floor((y * height) / H);
      const i = (py * width + px) * 4;
      grises[y * W + x] =
        0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    }
  }

  let hash = 0n;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W - 1; x++) {
      hash <<= 1n;
      if (grises[y * W + x] > grises[y * W + x + 1]) hash |= 1n;
    }
  }
  return hash;
}

// Distancia de Hamming entre dos hashes (bits distintos)
export function hamming(a: bigint, b: bigint): number {
  let x = a ^ b;
  let count = 0;
  while (x) {
    count += Number(x & 1n);
    x >>= 1n;
  }
  return count;
}

export function similitudHash(a: bigint, b: bigint): number {
  return 1 - hamming(a, b) / 64;
}

// ---------- Nivel 2: histograma de color (16 bins por canal) ----------
export function histogramaColor(imageData: ImageData): number[] {
  const bins = new Array<number>(48).fill(0);
  const { data } = imageData;
  const pixeles = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    bins[Math.floor(data[i] / 16)]++;
    bins[16 + Math.floor(data[i + 1] / 16)]++;
    bins[32 + Math.floor(data[i + 2] / 16)]++;
  }
  return bins.map((v) => v / pixeles);
}

// Correlación de histogramas (0..1)
export function similitudColor(h1: number[], h2: number[]): number {
  let dot = 0;
  let n1 = 0;
  let n2 = 0;
  for (let i = 0; i < h1.length; i++) {
    dot += h1[i] * h2[i];
    n1 += h1[i] * h1[i];
    n2 += h2[i] * h2[i];
  }
  if (n1 === 0 || n2 === 0) return 0;
  return dot / (Math.sqrt(n1) * Math.sqrt(n2));
}

// ---------- Score combinado y decisión ----------
export function scoreCombinado(simHash: number, simColor: number): number {
  return 0.65 * simHash + 0.35 * simColor;
}

export function resolverMatching(
  candidatos: Array<Candidato & { simHash: number; simColor: number }>
): ResultadoMatching {
  const ordenados = candidatos
    .map((c) => ({ ...c, score: scoreCombinado(c.simHash, c.simColor) }))
    .sort((a, b) => b.score - a.score);

  const top = ordenados[0];
  const alternativas = ordenados.slice(0, 3);

  if (top && top.score >= 0.92) {
    return {
      confianza: 'alta',
      matchDirecto: top,
      alternativas,
      sugerencia: 'vincular',
    };
  }
  if (top && top.score >= 0.75) {
    return {
      confianza: 'media',
      matchDirecto: null,
      alternativas,
      sugerencia: 'confirmar',
    };
  }
  return {
    confianza: 'baja',
    matchDirecto: null,
    alternativas,
    sugerencia: 'crear_nueva',
  };
}

// ---------- Utilidad: ImageData desde <img>, <video> o <canvas> ----------
export function extraerImageData(
  fuente: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
): ImageData {
  const canvas = document.createElement('canvas');
  const W = 256;
  const H = 256;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(fuente, 0, 0, W, H);
  return ctx.getImageData(0, 0, W, H);
}
