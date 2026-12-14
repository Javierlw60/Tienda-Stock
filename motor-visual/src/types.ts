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

/** Orientación de gradientes (8) y variación local de la tela (4). */
export interface HistogramaGradientes {
  bins: Float32Array;
}

/**
 * Descriptor de layout espacial 3×3 (ver src/layout.ts).
 * 9 celdas × 4 dimensiones (mediaR, mediaG, mediaB, ocupación).
 */
export interface DescriptorLayout {
  celdas: Float32Array;
}

/** Conjunto completo de características de una imagen. */
export interface CaracteristicasVisuales {
  /** Versión del extractor (para compatibilidad futura). */
  version: string;
  /** Versión del formato serializado al que pertenece este descriptor. */
  formatoVersion: number;
  hash: HashPerceptual;
  histogramaColor: HistogramaColor;
  momentosColor: MomentosColor;
  histogramaGradientes: HistogramaGradientes;
  /** Distribución espacial gruesa 3×3. */
  layout: DescriptorLayout;
  /** Colores predominantes en formato hex (#rrggbb). */
  coloresDominantes: string[];
}

// ─── Similitud ─────────────────────────────────────────────────────

export interface DesgloseSimilitud {
  /** 0..1, combinado ponderado. NO es probabilidad de acierto. */
  score: number;
  scoreHash: number;      // 1 - distanciaHamming/64
  scoreColor: number;     // similitud de histogramas HSV
  scoreGradientes: number; // orientación y variación local
  scoreMomentos: number;  // distancia de la media RGB
  scoreLayout: number;    // color y ocupación por celda
}

// ─── Referencias y candidatos ──────────────────────────────────────

/** Una prenda de referencia registrada (por el comerciante). */
export interface PrendaReferencia {
  id: string;
  /** Identificador del modelo de inventario al que pertenece (si ya existe). */
  modeloId?: string | null;
  /**
   * Identificador de variante SI el catálogo la tiene cargada. El motor NO
   * infiere talle, color ni variante: solo traslada este id.
   */
  varianteId?: string | null;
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
  /** Texto legible que explica por qué se sugiere este candidato. */
  explicacion: string;
  /**
   * Variante asociada SI EL CATÁLOGO LA TIENE CARGADA. El motor NUNCA infiere
   * talle, color ni variante: solo traslada el id que ya declaró el comerciante.
   * Si las fotos del mismo modelo declaran variantes distintas, queda null.
   */
  varianteId: string | null;
  /** Fotos de ese modelo que se colapsaron en este puesto. */
  fotosAgrupadas: number;
}

/** Decisión sugerida. El comerciante siempre puede confirmar o rechazar. */
export type EstadoCoincidencia =
  | 'coincidencia_fuerte'
  | 'revisar_candidatos'
  | 'prenda_nueva'
  | 'catalogo_vacio';

/**
 * Hasta cerrar el protocolo con prendas físicas, ninguna asociación se aplica
 * sola. Un score alto ordena candidatos. No identifica la prenda.
 */
export const CONFIRMACION_HUMANA_OBLIGATORIA = true;

/**
 * Versión del formato de serialización de descriptores.
 * Si cambia la composición del descriptor, este número debe aumentar y los
 * descriptores guardados con formato anterior deben regenerarse desde la foto
 * (ver src/serializacion.ts).
 */
/**
 * 3: se retiró el vector combinado. El formato 2 se regenera desde la foto.
 * 4: la prenda se separa del fondo. El layout guarda ocupación y la textura
 *     suma la variación por bloque. El formato 3 se regenera desde la foto.
 */
export const FORMATO_DESCRIPTOR = 4;

/** Resultado de una búsqueda de coincidencias. */
export interface ResultadoBusqueda {
  /** Ordenados de mayor a menor score. */
  candidatos: Candidato[];
  /** Mejor candidato (o null si no hay ninguno aceptable). */
  mejor: Candidato | null;
  /** Decisión sugerida. Nunca autoriza a vincular el modelo sin una persona. */
  sugerencia: EstadoCoincidencia;
  /** Motivo legible de la sugerencia. */
  motivo: string;
  /** Siempre true en esta fase. La aplicación no puede apagarlo. */
  requiereConfirmacion: true;
  /** Metadatos del proceso. */
  proceso: {
    versionExtractor: string;
    /** Versión del formato de descriptor usado en la comparación. */
    versionDescriptor: number;
    /** Milisegundos de normalización + extracción de características. */
    tiempoExtraccionMs: number;
    /** Milisegundos de comparación contra el catálogo. */
    tiempoBusquedaMs: number;
    /** Total (extracción + búsqueda). */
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
  /**
   * Pesos del score combinado.
   * PROVISIONALES: no están calibrados estadísticamente. Cualquier ajuste debe
   * hacerse con evidencia de evaluación (ver EVALUACION-MOTOR-VISUAL.md).
   */
  pesos: {
    hash: number;
    color: number;
    gradientes: number;
    momentos: number;
    layout: number;
  };
  /**
   * Ventana mínima entre el mejor y el segundo candidato para sugerir
   * coincidencia_fuerte. Si la ventana no se alcanza, la decisión decae a
   * revisar_candidatos (revisión manual), nunca a coincidencia automática.
   * PROVISIONAL: requiere evidencia para fijarlo definitivamente.
   */
  margenMinimo: number;
}

/**
 * Configuración por defecto.
 * Los pesos equivalen al "Motor C" evaluado en la Fase 2A.2 (0.70 × motor
 * clásico + 0.30 × layout 3×3) y son PROVISIONALES.
 */
export const CONFIG_POR_DEFECTO: ConfigMotor = {
  tamanoMaximo: 512,
  maxCandidatos: 5,
  umbralFuerte: 0.82,
  umbralDebil: 0.55,
  pesos: {
    hash: 0.105,
    color: 0.28,
    gradientes: 0.175,
    momentos: 0.14,
    layout: 0.30,
  },
  margenMinimo: 0.05,
};

// ─── Errores ───────────────────────────────────────────────────────

export type ErrorMotor =
  | { codigo: 'IMAGEN_INVALIDA'; detalle: string }
  | { codigo: 'IMAGEN_VACIA'; detalle: string }
  | { codigo: 'DIMENSION_INVALIDA'; detalle: string }
  | { codigo: 'PROCESAMIENTO_FALLIDO'; detalle: string }
  /** Descriptor serializado de otra versión de formato: hay que regenerarlo. */
  | { codigo: 'VERSION_DESCRIPTOR'; detalle: string }
  /** Datos de descriptor corruptos o incompletos. */
  | { codigo: 'DESCRIPTOR_INVALIDO'; detalle: string };

export type Resultado<T> =
  | { ok: true; valor: T }
  | { ok: false; error: ErrorMotor };
