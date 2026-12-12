/**
 * Serialización versionada de descriptores visuales.
 *
 * Los descriptores se guardan precalculados para que una búsqueda NO tenga que
 * descargar ni procesar todas las fotografías del inventario: se carga el
 * catálogo de descriptores y se compara en memoria.
 *
 * FORMATO:
 *  - Cada descriptor lleva `formato` (número entero) y `extractor` (versión).
 *  - Si el formato del archivo no coincide con FORMATO_DESCRIPTOR actual, la
 *    deserialización falla con VERSION_DESCRIPTOR y el descriptor debe
 *    REGENERARSE desde la fotografía original (mecanismo explícito: no se
 *    intenta "adivinar" datos que no están en el archivo).
 *
 * Un descriptor 1.x (sin layout espacial) no puede convertirse a 2.x sin la
 * imagen, porque el layout no se puede reconstruir desde las características
 * globales. Por eso la regeneración es explícita y no silenciosa.
 */

import type {
  CaracteristicasVisuales,
  DescriptorLayout,
  HashPerceptual,
  PrendaReferencia,
  Resultado,
} from './types';
import { FORMATO_DESCRIPTOR } from './types';

/** Descriptor serializado a JSON (sin BigInt ni Float32Array). */
export interface DescriptorSerializado {
  /** Versión del formato de serialización. */
  formato: number;
  /** Versión del extractor que lo produjo. */
  extractor: string;
  /** pHash como string hex de 16 dígitos (64 bits). */
  hash: string;
  histH: number[];
  histS: number[];
  histV: number[];
  grad: number[];
  momentos: {
    mediaR: number; mediaG: number; mediaB: number;
    desvioR: number; desvioG: number; desvioB: number;
  };
  layout: number[];
  coloresDominantes: string[];
  /** Vector combinado normalizado. */
  descriptor: number[];
}

/** Item de catálogo serializado: descriptor + ids que YA declaró el comercio. */
export interface ItemCatalogoSerializado {
  referenciaId: string;
  modeloId: string | null;
  varianteId: string | null;
  metadata?: PrendaReferencia['metadata'];
  caracteristicas: DescriptorSerializado;
}

/** Catálogo completo serializado (un comercio). */
export interface CatalogoSerializado {
  formato: number;
  items: ItemCatalogoSerializado[];
}

/** Entrada para armar un catálogo serializado desde descriptores en memoria. */
export interface ItemCatalogoEntrada {
  referenciaId: string;
  modeloId?: string | null;
  varianteId?: string | null;
  metadata?: PrendaReferencia['metadata'];
  caracteristicas: CaracteristicasVisuales;
}

/** Item de catálogo ya deserializado y validado. */
export interface ItemCatalogoDeserializado {
  referenciaId: string;
  modeloId: string | null;
  varianteId: string | null;
  metadata?: PrendaReferencia['metadata'];
  caracteristicas: CaracteristicasVisuales;
}

// ─── Helpers ───────────────────────────────────────────────────────

function hashAHex(h: HashPerceptual): string {
  return h.toString(16).padStart(16, '0');
}

function hexAHash(hex: string): HashPerceptual | null {
  if (typeof hex !== 'string' || !/^[0-9a-fA-F]{1,16}$/.test(hex)) return null;
  return BigInt('0x' + hex);
}

function aNumero(x: Float32Array | number[]): number[] {
  return Array.from(x as Float32Array);
}

function aFloat32(x: unknown, largo: number | null): Float32Array | null {
  if (!Array.isArray(x) || x.some((v) => typeof v !== 'number' || !Number.isFinite(v))) {
    return null;
  }
  if (largo !== null && x.length !== largo) return null;
  return Float32Array.from(x as number[]);
}

// ─── Serialización ─────────────────────────────────────────────────

export function serializarCaracteristicas(
  car: CaracteristicasVisuales
): DescriptorSerializado {
  return {
    formato: FORMATO_DESCRIPTOR,
    extractor: car.version,
    hash: hashAHex(car.hash),
    histH: aNumero(car.histogramaColor.binsH),
    histS: aNumero(car.histogramaColor.binsS),
    histV: aNumero(car.histogramaColor.binsV),
    grad: aNumero(car.histogramaGradientes.bins),
    momentos: { ...car.momentosColor },
    layout: aNumero(car.layout.celdas),
    coloresDominantes: [...car.coloresDominantes],
    descriptor: aNumero(car.descriptor),
  };
}

/**
 * ¿Este dato serializado necesita regenerarse desde la foto para usarse?
 * Devuelve true para formatos anteriores, desconocidos o corruptos.
 */
export function requiereRegeneracion(dato: unknown): boolean {
  if (typeof dato !== 'object' || dato === null) return true;
  const formato = (dato as { formato?: unknown }).formato;
  return formato !== FORMATO_DESCRIPTOR;
}

/**
 * Deserializa un descriptor guardado.
 * Solo acepta el formato actual; cualquier otro formato exige regeneración
 * explícita desde la fotografía original.
 */
export function deserializarCaracteristicas(
  dato: unknown
): Resultado<CaracteristicasVisuales> {
  if (typeof dato !== 'object' || dato === null) {
    return {
      ok: false,
      error: { codigo: 'DESCRIPTOR_INVALIDO', detalle: 'El descriptor no es un objeto' },
    };
  }
  const d = dato as Partial<DescriptorSerializado>;

  if (d.formato !== FORMATO_DESCRIPTOR) {
    return {
      ok: false,
      error: {
        codigo: 'VERSION_DESCRIPTOR',
        detalle:
          `Formato de descriptor ${String(d.formato)} no soportado ` +
          `(actual: ${FORMATO_DESCRIPTOR}). Regenerá el descriptor desde la ` +
          `fotografía original con procesarFoto()/extraerCaracteristicas().`,
      },
    };
  }

  const hash = hexAHash(d.hash ?? '');
  const histH = aFloat32(d.histH, 12);
  const histS = aFloat32(d.histS, 6);
  const histV = aFloat32(d.histV, 6);
  const grad = aFloat32(d.grad, 8);
  const layoutCeldas = aFloat32(d.layout, 27); // DIMS_LAYOUT (3×3×3)
  const descriptor = aFloat32(d.descriptor, null);
  const mom = d.momentos;

  const momentosOk =
    typeof mom === 'object' && mom !== null &&
    ['mediaR', 'mediaG', 'mediaB', 'desvioR', 'desvioG', 'desvioB'].every(
      (k) => typeof (mom as Record<string, unknown>)[k] === 'number'
    );

  if (
    hash === null || !histH || !histS || !histV || !grad ||
    !layoutCeldas || !descriptor || !momentosOk
  ) {
    return {
      ok: false,
      error: {
        codigo: 'DESCRIPTOR_INVALIDO',
        detalle: 'El descriptor está incompleto o corrupto. Regeneralo desde la foto.',
      },
    };
  }

  return {
    ok: true,
    valor: {
      version: typeof d.extractor === 'string' ? d.extractor : 'desconocida',
      formatoVersion: FORMATO_DESCRIPTOR,
      hash,
      histogramaColor: { binsH: histH, binsS: histS, binsV: histV },
      momentosColor: { ...(mom as CaracteristicasVisuales['momentosColor']) },
      histogramaGradientes: { bins: grad },
      layout: { celdas: layoutCeldas } as DescriptorLayout,
      coloresDominantes: Array.isArray(d.coloresDominantes)
        ? d.coloresDominantes.filter((c) => typeof c === 'string')
        : [],
      descriptor,
    },
  };
}

// ─── Catálogo (para precálculo y reutilización) ────────────────────

export function serializarCatalogo(items: ItemCatalogoEntrada[]): CatalogoSerializado {
  return {
    formato: FORMATO_DESCRIPTOR,
    items: items.map((it) => ({
      referenciaId: it.referenciaId,
      modeloId: it.modeloId ?? null,
      varianteId: it.varianteId ?? null,
      metadata: it.metadata,
      caracteristicas: serializarCaracteristicas(it.caracteristicas),
    })),
  };
}

export function deserializarCatalogo(
  dato: unknown
): Resultado<ItemCatalogoDeserializado[]> {
  if (typeof dato !== 'object' || dato === null) {
    return {
      ok: false,
      error: { codigo: 'DESCRIPTOR_INVALIDO', detalle: 'El catálogo no es un objeto' },
    };
  }
  const cat = dato as Partial<CatalogoSerializado>;
  if (cat.formato !== FORMATO_DESCRIPTOR) {
    return {
      ok: false,
      error: {
        codigo: 'VERSION_DESCRIPTOR',
        detalle:
          `Catálogo con formato ${String(cat.formato)} (actual: ` +
          `${FORMATO_DESCRIPTOR}). Regenerá los descriptores desde las fotos.`,
      },
    };
  }
  if (!Array.isArray(cat.items)) {
    return {
      ok: false,
      error: { codigo: 'DESCRIPTOR_INVALIDO', detalle: 'El catálogo no tiene items' },
    };
  }

  const salida: ItemCatalogoDeserializado[] = [];
  for (const it of cat.items) {
    const car = deserializarCaracteristicas(it?.caracteristicas);
    if (!car.ok) return car;
    salida.push({
      referenciaId: String(it.referenciaId),
      modeloId: it.modeloId ?? null,
      varianteId: it.varianteId ?? null,
      metadata: it.metadata,
      caracteristicas: car.valor,
    });
  }
  return { ok: true, valor: salida };
}
