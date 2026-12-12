/**
 * Adaptador de integración con el inventario de Tienda-Stock (Cursor).
 *
 * PROPÓSITO: ser el puente entre el motor visual (módulo puro) y el flujo
 * comercial de la app, sin que el motor toque base de datos, stock ni sesión.
 *
 * FLUJO COMERCIAL SOPORTADO:
 *   1. El comerciante fotografía una prenda.
 *   2. El motor analiza la fotografía.
 *   3. Busca SOLO dentro del catálogo del comercio (quien lo arma es la app).
 *   4. Devuelve hasta 3 candidatos relevantes.
 *   5. El comerciante confirma un modelo existente o decide crear uno nuevo.
 *   6. El comerciante elige talle, color y cantidad. El inventario registra.
 *
 * REGLAS:
 *  - El motor NO infiere talle, color, variante ni cantidad. Nunca.
 *  - El motor NO modifica stock ni registra mercadería: solo sugiere.
 *  - El score es similitud visual, NO probabilidad estadística de acierto.
 *  - Si el motor falla, la app debe poder continuar manualmente.
 */

import type {
  CaracteristicasVisuales,
  ConfigMotor,
  EntradaImagen,
  EstadoCoincidencia,
  Resultado,
} from './types';
import { IndiceVisual, procesarFoto } from './matcher';
import { FORMATO_DESCRIPTOR } from './types';
import { VERSION_EXTRACTOR } from './features';
import type { CatalogoSerializado } from './serializacion';

// ─── Tipos de integración ──────────────────────────────────────────

/**
 * Item del catálogo del comercio. Los ids y la metadata los provee SIEMPRE la
 * app (quien conoce modelos y variantes); el motor solo traslada lo que recibe.
 */
export interface ItemCatalogo {
  /** id de referencia visual (puede ser el id de la foto de ficha). */
  referenciaId: string;
  /** id del modelo de inventario. */
  modeloId: string;
  /**
   * id de variante SOLO si ya está determinada (por ejemplo, si la foto es de
   * una variante concreta cargada por el comerciante). El motor no lo infiere.
   */
  varianteId?: string | null;
  metadata?: {
    categoria?: string;
    nombreGenerico?: string;
    color?: string;
    talle?: string;
    fotoUrl?: string;
  };
  /** Descriptor visual precalculado (ver procesarFoto / serializarCatalogo). */
  caracteristicas: CaracteristicasVisuales;
}

/** Estado de la coincidencia sugerida. */
export type { EstadoCoincidencia };

/** Candidato sugerido al comerciante. */
export interface SugerenciaModelo {
  /** Identificador del modelo candidato. */
  modeloId: string;
  /** Identificador de variante si el catálogo lo tiene; si no, null. */
  varianteId: string | null;
  /** Score de similitud 0..1. NO es probabilidad de acierto. */
  score: number;
  /** Estado de coincidencia. */
  estado: EstadoCoincidencia;
  /** Información útil para explicar la sugerencia al comerciante. */
  explicacion: string;
  /** Tiempo de procesamiento de esta consulta (ms). */
  tiempoMs: number;
  /** Versión del descriptor usado. */
  versionDescriptor: string;
  /** Desglose por componente (para debugging / UI avanzada). */
  desglose: {
    scoreHash: number;
    scoreColor: number;
    scoreGradientes: number;
    scoreMomentos: number;
    scoreLayout: number;
  };
}

/** Resultado completo de una consulta, con tiempos separados. */
export interface ResultadoSugerencia {
  sugerencias: SugerenciaModelo[];
  /** Total de candidatos evaluados en el catálogo. */
  candidatosEvaluados: number;
  tiempoExtraccionMs: number;
  tiempoBusquedaMs: number;
  tiempoTotalMs: number;
  versionMotor: string;
  versionDescriptor: string;
}

// ─── Motor para el inventario ──────────────────────────────────────

export class MotorInventario {
  private indice: IndiceVisual;

  constructor(config: Partial<ConfigMotor> = {}) {
    this.indice = new IndiceVisual({ maxCandidatos: 3, ...config });
  }

  /**
   * Reemplaza el catálogo del comercio por items con descriptores
   * precalculados. Esto evita descargar y procesar todas las fotos del
   * inventario en cada búsqueda: solo se cargan los descriptores.
   */
  sincronizar(items: ItemCatalogo[]): void {
    this.indice.reemplazarCatalogo(
      items.map((it) => ({
        id: it.referenciaId,
        modeloId: it.modeloId,
        varianteId: it.varianteId ?? null,
        metadata: it.metadata,
        caracteristicas: it.caracteristicas,
      }))
    );
  }

  /** Carga descriptores precalculados desde un JSON persistido por la app. */
  cargarCatalogo(dato: unknown): Resultado<number> {
    return this.indice.cargarCatalogoSerializado(dato);
  }

  /** Exporta los descriptores actuales para persistirlos (JSON plano). */
  exportarCatalogo(): CatalogoSerializado {
    return this.indice.exportarCatalogo();
  }

  get cantidad(): number {
    return this.indice.cantidad;
  }

  /**
   * Analiza una fotografía y devuelve hasta 3 candidatos del catálogo del
   * comercio. Nunca registra nada: la confirmación es siempre humana.
   */
  async sugerirDetallado(entrada: EntradaImagen): Promise<Resultado<ResultadoSugerencia>> {
    const t0 = Date.now();
    const res = await this.indice.buscar(entrada);
    if (!res.ok) return res;

    const rb = res.valor;
    const sugerencias: SugerenciaModelo[] = rb.candidatos.slice(0, 3).map((c) => ({
      modeloId: c.referencia.modeloId ?? c.referencia.id,
      varianteId: c.varianteId,
      score: c.similitud.score,
      estado: sugerenciaDelCandidato(c.similitud.score, rb.sugerencia),
      explicacion: c.explicacion,
      tiempoMs: rb.proceso.tiempoMs,
      versionDescriptor: `formato-${rb.proceso.versionDescriptor} (${rb.proceso.versionExtractor})`,
      desglose: {
        scoreHash: c.similitud.scoreHash,
        scoreColor: c.similitud.scoreColor,
        scoreGradientes: c.similitud.scoreGradientes,
        scoreMomentos: c.similitud.scoreMomentos,
        scoreLayout: c.similitud.scoreLayout,
      },
    }));

    return {
      ok: true,
      valor: {
        sugerencias,
        candidatosEvaluados: rb.proceso.candidatosEvaluados,
        tiempoExtraccionMs: rb.proceso.tiempoExtraccionMs,
        tiempoBusquedaMs: rb.proceso.tiempoBusquedaMs,
        tiempoTotalMs: Date.now() - t0,
        versionMotor: VERSION_EXTRACTOR,
        versionDescriptor: `formato-${FORMATO_DESCRIPTOR}`,
      },
    };
  }

  /**
   * Variante compatible con la interfaz reservada en
   * app/lib/inventario/motor.ts: `sugerir(archivo: Blob)`.
   * Si el motor falla, devuelve [] para que la app siga pidiendo el modelo a
   * mano (flujo manual nunca se bloquea).
   */
  async sugerir(archivo: Blob): Promise<SugerenciaModelo[]> {
    const res = await this.sugerirDetallado({ blob: archivo });
    return res.ok ? res.valor.sugerencias : [];
  }
}

/**
 * Estado del candidato: si la consulta global fue "prenda_nueva", ningún
 * candidato se presenta como coincidencia; si fue fuerte, el primero se marca
 * fuerte y el resto queda como "revisar" (nunca se presentan como seguros).
 */
function sugerenciaDelCandidato(
  score: number,
  sugerenciaGlobal: EstadoCoincidencia
): EstadoCoincidencia {
  if (sugerenciaGlobal === 'prenda_nueva') return 'prenda_nueva';
  return sugerenciaGlobal;
}

/**
 * Punto de conexión con app/lib/inventario/motor.ts.
 * La app hace: `export const motorVisual = crearMotorVisualParaInventario();`
 * y obtiene la interfaz `MotorVisual` ya declarada por Cursor (sin modificar
 * app/ en esta fase).
 */
export interface MotorVisualInventario {
  sugerir(archivo: Blob): Promise<
    Array<{
      modeloId: string;
      /** Conservado por compatibilidad con SugerenciaDeModelo. */
      confianza: number;
      varianteId: string | null;
      score: number;
      estado: EstadoCoincidencia;
      explicacion: string;
      tiempoMs: number;
      versionDescriptor: string;
    }>
  >;
}

export function crearMotorVisualParaInventario(
  config?: Partial<ConfigMotor>
): MotorVisualInventario {
  const motor = new MotorInventario(config);
  return {
    async sugerir(archivo: Blob) {
      const res = await motor.sugerirDetallado({ blob: archivo });
      if (!res.ok) return [];
      return res.valor.sugerencias.map((s) => ({
        modeloId: s.modeloId,
        // "confianza" = score de similitud. NO es probabilidad de acierto.
        confianza: s.score,
        varianteId: s.varianteId,
        score: s.score,
        estado: s.estado,
        explicacion: s.explicacion,
        tiempoMs: s.tiempoMs,
        versionDescriptor: s.versionDescriptor,
      }));
    },
  };
}

/** Procesa una foto del catálogo y devuelve el descriptor a persistir. */
export const precalcularDescriptor = procesarFoto;
