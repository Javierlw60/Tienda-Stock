/**
 * Búsqueda de coincidencias — ranking, umbrales, decisión asistida.
 *
 * REGLAS DE NEGOCIO INCORPORADAS:
 *  - El motor NUNCA modifica stock automáticamente.
 *  - El motor NO inventa talle, variante ni cantidad.
 *  - Un score alto sugiere; el comerciante confirma siempre.
 *  - No se presentan scores como probabilidades calibradas.
 *  - La búsqueda es SIEMPRE dentro del catálogo de un solo comercio.
 *  - Una coincidencia solo se sugiere como fuerte si además del score supera
 *    una ventana mínima respecto del segundo candidato (evita falsas
 *    coincidencias fuertes cuando hay dos modelos casi idénticos).
 *  - "revisar_candidatos" y "prenda_nueva" NO son lo mismo: lo primero es
 *    "hay parecidos, mirá"; lo segundo es "no hay nada parecido".
 */

import type {
  Candidato,
  CaracteristicasVisuales,
  ConfigMotor,
  EntradaImagen,
  EstadoCoincidencia,
  PrendaReferencia,
  Resultado,
  ResultadoBusqueda,
} from './types';
import { CONFIG_POR_DEFECTO, FORMATO_DESCRIPTOR } from './types';
import { normalizarImagen } from './preprocess';
import { extraerCaracteristicas, VERSION_EXTRACTOR } from './features';
import { calcularSimilitud } from './similarity';
import type { DesgloseSimilitud } from './types';
import {
  deserializarCatalogo,
  serializarCatalogo,
  type CatalogoSerializado,
  type ItemCatalogoEntrada,
} from './serializacion';

/**
 * Índice en memoria de prendas de referencia.
 * La persistencia y el aislamiento por comercio los provee la integración
 * (Cursor / base de datos). Este índice es un módulo puro de comparación.
 */
export class IndiceVisual {
  private referencias: PrendaReferencia[] = [];
  private config: ConfigMotor;

  constructor(config: Partial<ConfigMotor> = {}) {
    this.config = {
      ...CONFIG_POR_DEFECTO,
      ...config,
      pesos: { ...CONFIG_POR_DEFECTO.pesos, ...config.pesos },
    };
  }

  /** Registra o reemplaza una prenda de referencia. */
  agregar(ref: PrendaReferencia): void {
    const i = this.referencias.findIndex((r) => r.id === ref.id);
    if (i >= 0) this.referencias[i] = ref;
    else this.referencias.push(ref);
  }

  /** Elimina una referencia por id. */
  eliminar(id: string): void {
    this.referencias = this.referencias.filter((r) => r.id !== id);
  }

  /** Reemplaza el catálogo completo por descriptores ya precalculados. */
  reemplazarCatalogo(referencias: PrendaReferencia[]): void {
    this.referencias = [...referencias];
  }

  /**
   * Carga un catálogo serializado (descriptores precalculados).
   * NO descarga ni procesa fotografías: eso ya se hizo antes.
   */
  cargarCatalogoSerializado(dato: unknown): Resultado<number> {
    const cat = deserializarCatalogo(dato);
    if (!cat.ok) return cat;
    this.referencias = cat.valor.map((it) => ({
      id: it.referenciaId,
      modeloId: it.modeloId,
      varianteId: it.varianteId,
      metadata: it.metadata,
      caracteristicas: it.caracteristicas,
    }));
    return { ok: true, valor: this.referencias.length };
  }

  /** Exporta el catálogo con descriptores precalculados (JSON serializable). */
  exportarCatalogo(): CatalogoSerializado {
    const items: ItemCatalogoEntrada[] = this.referencias.map((r) => ({
      referenciaId: r.id,
      modeloId: r.modeloId ?? null,
      varianteId: r.varianteId ?? null,
      metadata: r.metadata,
      caracteristicas: r.caracteristicas,
    }));
    return serializarCatalogo(items);
  }

  get cantidad(): number {
    return this.referencias.length;
  }

  get configActiva(): ConfigMotor {
    return this.config;
  }

  /**
   * Procesa una foto y busca candidatos contra el índice.
   * Flujo completo: normalizar → extraer → comparar → rankear → sugerir.
   */
  async buscar(
    entrada: EntradaImagen
  ): Promise<Resultado<ResultadoBusqueda>> {
    const t0 = Date.now();

    const norm = await normalizarImagen(entrada, this.config.tamanoMaximo);
    if (!norm.ok) return norm;

    const tExtrae = Date.now();
    const car = extraerCaracteristicas(norm.valor);
    const finExtraccion = Date.now();
    if (!car.ok) return car;

    return {
      ok: true,
      valor: this.buscarConCaracteristicas(car.valor, {
        t0,
        tiempoExtraccionMs: finExtraccion - tExtrae,
      }),
    };
  }

  /**
   * Búsqueda directa con características ya extraídas.
   * Útil para reutilizar el resultado del alta de mercadería durante una venta.
   */
  buscarConCaracteristicas(
    car: CaracteristicasVisuales,
    tiempos: { t0?: number; tiempoExtraccionMs?: number } = {}
  ): ResultadoBusqueda {
    const t0 = tiempos.t0 ?? Date.now();
    const tBusqueda = Date.now();

    const candidatos: Candidato[] = this.referencias.map((ref) => {
      const similitud = calcularSimilitud(car, ref.caracteristicas, this.config.pesos);
      return {
        referencia: ref,
        similitud,
        varianteId: ref.varianteId ?? null,
        explicacion: explicarSimilitud(ref, similitud),
      };
    });

    candidatos.sort((a, b) => b.similitud.score - a.similitud.score);
    const top = candidatos.slice(0, this.config.maxCandidatos);
    const finBusqueda = Date.now();

    const mejor = top.length > 0 ? top[0] : null;
    const segundo = top.length > 1 ? top[1] : null;
    const { sugerencia, motivo } = decidir(mejor, segundo, this.config);

    return {
      candidatos: top,
      mejor: sugerencia === 'prenda_nueva' ? null : mejor,
      sugerencia,
      motivo,
      proceso: {
        versionExtractor: VERSION_EXTRACTOR,
        versionDescriptor: FORMATO_DESCRIPTOR,
        tiempoExtraccionMs: tiempos.tiempoExtraccionMs ?? 0,
        tiempoBusquedaMs: finBusqueda - tBusqueda,
        tiempoMs: Date.now() - t0,
        candidatosEvaluados: this.referencias.length,
      },
    };
  }
}

// ─── Decisión ──────────────────────────────────────────────────────

/**
 * Decide la sugerencia final.
 *
 * coincidencia_fuerte requiere:
 *   1. score >= umbralFuerte, y
 *   2. superar al segundo candidato por al menos `margenMinimo`.
 * Si (2) falla, decae a revisar_candidatos: son candidatos tan parecidos entre
 * sí que decidir por el comerciante sería inventar.
 */
function decidir(
  mejor: Candidato | null,
  segundo: Candidato | null,
  config: ConfigMotor
): { sugerencia: EstadoCoincidencia; motivo: string } {
  if (!mejor) {
    return {
      sugerencia: 'prenda_nueva',
      motivo:
        'El catálogo está vacío. Registrá el modelo nuevo y cargá sus fotos.',
    };
  }

  const score = mejor.similitud.score;
  const margen = segundo ? score - segundo.similitud.score : Number.POSITIVE_INFINITY;

  if (score >= config.umbralFuerte) {
    if (margen >= config.margenMinimo) {
      return {
        sugerencia: 'coincidencia_fuerte',
        motivo:
          'La foto coincide fuertemente con una prenda registrada y supera ' +
          'claramente al resto. Confirmá que es la misma antes de asociarla.',
      };
    }
    return {
      sugerencia: 'revisar_candidatos',
      motivo:
        'Hay más de un candidato casi idéntico (la diferencia es menor a la ' +
        'ventana mínima). No se puede decidir automáticamente: revisá cuál es.',
    };
  }

  if (score >= config.umbralDebil) {
    return {
      sugerencia: 'revisar_candidatos',
      motivo:
        'Hay prendas parecidas pero no se puede decidir automáticamente. ' +
        'Revisá las alternativas y confirmá cuál es.',
    };
  }

  return {
    sugerencia: 'prenda_nueva',
    motivo:
      'No se encontraron coincidencias suficientes. ' +
      'Probablemente sea una prenda nueva.',
  };
}

/** Explicación legible de por qué se sugiere un candidato. */
function explicarSimilitud(ref: PrendaReferencia, s: DesgloseSimilitud): string {
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const partes = [
    `color ${pct(s.scoreColor)}`,
    `estructura ${pct(s.scoreLayout)}`,
    `textura ${pct(s.scoreGradientes)}`,
    `forma ${pct(s.scoreHash)}`,
    `paleta ${pct(s.scoreMomentos)}`,
  ];
  const nombre = ref.metadata?.nombreGenerico
    ? `${ref.metadata.nombreGenerico}${ref.metadata.color ? ` ${ref.metadata.color}` : ''}`
    : ref.id;
  return `${nombre} — similitud global ${pct(s.score)} (${partes.join(', ')}).`;
}

// ─── Funciones de conveniencia (API de alto nivel) ─────────────────

/** Procesa una foto y devuelve características listas para guardar. */
export async function procesarFoto(
  entrada: EntradaImagen,
  config?: Partial<ConfigMotor>
): Promise<Resultado<CaracteristicasVisuales>> {
  const tamano = config?.tamanoMaximo ?? CONFIG_POR_DEFECTO.tamanoMaximo;
  const norm = await normalizarImagen(entrada, tamano);
  if (!norm.ok) return norm;
  return extraerCaracteristicas(norm.valor);
}

/** Compara dos conjuntos de características directamente. */
export function compararCaracteristicas(
  a: CaracteristicasVisuales,
  b: CaracteristicasVisuales,
  config?: Partial<ConfigMotor>
) {
  return calcularSimilitud(a, b, {
    ...CONFIG_POR_DEFECTO.pesos,
    ...config?.pesos,
  });
}
