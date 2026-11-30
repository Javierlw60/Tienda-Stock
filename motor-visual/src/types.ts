/**
 * Motor Visual Tienda-Stock — Tipos públicos
 *
 * Módulo independiente de reconocimiento visual de prendas.
 * Sin dependencias externas. Sin acceso a base de datos, auth ni inventario.
 * Diseñado para integrarse después con Cursor (Fase 2: inventario).
 */

// ─── Imagen ────────────────────────────────────────────────────────

/** Imagen normalizada lista para extraer características. */
export interface ImagenNormalizada {
  /** Píxeles RGBA, fila por fila. */
  pixels: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Entrada del usuario: File, Blob o ImageData (según entorno). */
export type EntradaImagen = ImageData | { blob: Blob; orientacionExif?: number };

// ─── Características ───────────────────────────────────────────────

/** Hash perceptual (pHash DCT, 64 bits). */
export type HashPerceptual = bigint;

/** Histograma de color en espacio HSV (normalizado a suma 1). */
export interface HistogramaColor {
  /** bins de tono (H) */
  binsH: Float32Array;
  /** bins de saturación (S) */
  binsS: Float32Array;
  /** bins de brillo (V) */
  binsV: Float32Array;
}

/** Momentos de color: media y desvío por canal. */
export interface MomentosColor {
  mediaR: number; mediaG: number; mediaB: number;
  desvioR: number; desvioG: number; desvioB: number;
}

/** Histograma de orientación de gradientes (textura/forma). */
export interface HistogramaGradientes {
  bins: Float32Array; // 8 orientaciones, magnitud acumulada
}

/** Conjunto completo de características de una imagen. */
export interface CaracteristicasVisuales {
  /** Versión del extractor (para compatibilidad futura). */
  version: string;
  hash: HashPerceptual;
  histogramaColor: HistogramaColor;
  momentosColor: MomentosColor;
  histogramaGradientes: HistogramaGradientes;
  /** Colores predominantes en formato hex (#rrggbb). */
  coloresDominantes: string[];
  /** Vector combinado normalizado (para similitud coseno). */
  descriptor: Float32Array;
}

// ─── Similitud ─────────────────────────────────────────────────────

export interface DesgloseSimilitud {
  /** 0..1, combinado ponderado. NO es probabilidad de acierto. */
  score: number;
  scoreHash: number;      // 1 - distanciaHamming/64
  scoreColor: number;     // similitud de histogramas HSV
  scoreGradientes: number; // coseno de histograma de gradientes
  scoreMomentos: number;  // inverso de distancia euclídea
}

// ─── Referencias y candidatos ──────────────────────────────────────

/** Una prenda de referencia registrada (por el comerciante). */
export interface PrendaReferencia {
  id: string;
  /** Datos visuales precalculados. */
  caracteristicas: CaracteristicasVisuales;
  /** Metadata que define el comerciante (talle, variante, etc.). El motor NO la infiere. */
  metadata?: {
    categoria?: string;
    nombreGenerico?: string;
    color?: string;
    talle?: string;
    fotoUrl?: string;
  };
}

/** Candidato devuelto por la búsqueda. */
export interface Candidato {
  referencia: PrendaReferencia;
  similitud: DesgloseSimilitud;
}

/** Resultado de una búsqueda de coincidencias. */
export interface ResultadoBusqueda {
  /** Ordenados de mayor a menor score. */
  candidatos: Candidato[];
  /** Mejor candidato (o null si no hay ninguno aceptable). */
  mejor: Candidato | null;
  /** Decisión sugerida — el comerciante siempre puede confirmar/rechazar. */
  sugerencia: 'coincidencia_fuerte' | 'revisar_candidatos' | 'prenda_nueva';
  /** Motivo legible de la sugerencia. */
  motivo: string;
  /** Metadatos del proceso. */
  proceso: {
    versionExtractor: string;
    tiempoMs: number;
    candidatosEvaluados: number;
  };
}

// ─── Configuración ─────────────────────────────────────────────────

export interface ConfigMotor {
  /** Largo máximo del lado mayor al normalizar (px). */
  tamanoMaximo: number;
  /** Candidatos máximos a devolver. */
  maxCandidatos: number;
  /** Umbral para sugerir coincidencia_fuerte. */
  umbralFuerte: number;
  /** Umbral para sugerir revisar_candidatos (por debajo: prenda_nueva). */
  umbralDebil: number;
  /** Pesos del score combinado. */
  pesos: {
    hash: number;
    color: number;
    gradientes: number;
    momentos: number;
  };
}

export const CONFIG_POR_DEFECTO: ConfigMotor = {
  tamanoMaximo: 512,
  maxCandidatos: 5,
  umbralFuerte: 0.82,
  umbralDebil: 0.55,
  pesos: { hash: 0.15, color: 0.40, gradientes: 0.25, momentos: 0.20 },
};

// ─── Errores ───────────────────────────────────────────────────────

export type ErrorMotor =
  | { codigo: 'IMAGEN_INVALIDA'; detalle: string }
  | { codigo: 'IMAGEN_VACIA'; detalle: string }
  | { codigo: 'DIMENSION_INVALIDA'; detalle: string }
  | { codigo: 'PROCESAMIENTO_FALLIDO'; detalle: string };

export type Resultado<T> =
  | { ok: true; valor: T }
  | { ok: false; error: ErrorMotor };
