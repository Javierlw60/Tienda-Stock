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
 * El formato 2 guardaba además un vector combinado que el ranking no usaba.
 * No se puede asumir que un archivo viejo sigue siendo válido: se regenera
 * desde la fotografía. La regeneración es explícita y no silenciosa.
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
  /** pHash como hex. Son 63 bits: la submatriz 8×8 sin la componente continua. */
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

const MAX_ITEMS_CATALOGO = 10_000;
const MAX_ID = 120;

function hexAHash(hex: string): HashPerceptual | null {
  if (typeof hex !== 'string' || !/^[0-9a-fA-F]{1,16}$/.test(hex)) return null;
  const hash = BigInt('0x' + hex);
  if (hash < 0n || hash >= 1n << 63n) return null;
  return hash;
}

function vectorEnRango(
  x: unknown,
  largo: number,
  minimo: number,
  maximo: number
): Float32Array | null {
  const vec = aFloat32(x, largo);
  if (!vec) return null;
  for (let i = 0; i < vec.length; i++) {
    if (vec[i] < minimo || vec[i] > maximo) return null;
  }
  return vec;
}

function momentosValidos(mom: unknown): mom is CaracteristicasVisuales['momentosColor'] {
  if (typeof mom !== 'object' || mom === null) return false;
  const claves = ['mediaR', 'mediaG', 'mediaB', 'desvioR', 'desvioG', 'desvioB'] as const;
  for (const clave of claves) {
    const valor = (mom as Record<string, unknown>)[clave];
    if (typeof valor !== 'number' || !Number.isFinite(valor) || valor < 0 || valor > 1) {
      return false;
    }
  }
  return true;
}

function idValido(valor: unknown): valor is string {
  return typeof valor === 'string' && valor.length > 0 && valor.length <= MAX_ID;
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

  if (Array.isArray((d as { descriptor?: unknown }).descriptor)) {
    return {
      ok: false,
      error: {
        codigo: 'DESCRIPTOR_INVALIDO',
        detalle:
          'Este formato no guarda el vector combinado. Regenerá el descriptor desde la foto.',
      },
    };
  }

  const hash = hexAHash(d.hash ?? '');
  const histH = vectorEnRango(d.histH, 12, 0, 1);
  const histS = vectorEnRango(d.histS, 6, 0, 1);
  const histV = vectorEnRango(d.histV, 6, 0, 1);
  const grad = vectorEnRango(d.grad, 12, 0, 1);
  const layoutCeldas = vectorEnRango(d.layout, 36, 0, 1);
  const mom = d.momentos;

  const colores = Array.isArray(d.coloresDominantes) ? d.coloresDominantes : null;
  const coloresOk =
    colores !== null &&
    colores.length <= 8 &&
    colores.every((c) => typeof c === 'string' && c.length <= 16);

  if (
    hash === null || !histH || !histS || !histV || !grad ||
    !layoutCeldas || !momentosValidos(mom) || !coloresOk
  ) {
    return {
      ok: false,
      error: {
        codigo: 'DESCRIPTOR_INVALIDO',
        detalle: 'El descriptor está incompleto, fuera de rango o corrupto. Regeneralo desde la foto.',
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
      momentosColor: { ...mom },
      histogramaGradientes: { bins: grad },
      layout: { celdas: layoutCeldas } as DescriptorLayout,
      coloresDominantes: colores.filter((c) => typeof c === 'string'),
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
  if (!Array.isArray(cat.items) || cat.items.length > MAX_ITEMS_CATALOGO) {
    return {
      ok: false,
      error: { codigo: 'DESCRIPTOR_INVALIDO', detalle: 'El catálogo no tiene una lista de items válida' },
    };
  }

  const salida: ItemCatalogoDeserializado[] = [];
  for (const it of cat.items) {
    if (!it || typeof it !== 'object' || !idValido(it.referenciaId)) {
      return {
        ok: false,
        error: { codigo: 'DESCRIPTOR_INVALIDO', detalle: 'Un item del catálogo no tiene referenciaId' },
      };
    }
    if (it.modeloId != null && !idValido(it.modeloId)) {
      return {
        ok: false,
        error: { codigo: 'DESCRIPTOR_INVALIDO', detalle: 'modeloId inválido' },
      };
    }
    if (it.varianteId != null && !idValido(it.varianteId)) {
      return {
        ok: false,
        error: { codigo: 'DESCRIPTOR_INVALIDO', detalle: 'varianteId inválido' },
      };
    }
    const car = deserializarCaracteristicas(it.caracteristicas);
    if (!car.ok) return car;
    salida.push({
      referenciaId: it.referenciaId,
      modeloId: it.modeloId ?? null,
      varianteId: it.varianteId ?? null,
      metadata: it.metadata,
      caracteristicas: car.valor,
    });
  }
  return { ok: true, valor: salida };
}
