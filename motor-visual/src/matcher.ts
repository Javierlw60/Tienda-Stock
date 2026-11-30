/**
 * Búsqueda de coincidencias — ranking, umbrales, decisión asistida.
 *
 * REGLAS DE NEGOCIO INCORPORADAS:
 *  - El motor NUNCA modifica stock automáticamente.
 *  - El motor NO inventa talle, variante ni cantidad.
 *  - Un score alto sugiere; el comerciante confirma siempre.
 *  - No se presentan scores como probabilidades calibradas.
 *  - La búsqueda es SIEMPRE dentro del catálogo de un solo comercio.
 */

import type {
  Candidato,
  CaracteristicasVisuales,
  ConfigMotor,
  EntradaImagen,
  PrendaReferencia,
  Resultado,
  ResultadoBusqueda,
} from './types';
import { CONFIG_POR_DEFECTO } from './types';
import { normalizarImagen } from './preprocess';
import { extraerCaracteristicas, VERSION_EXTRACTOR } from './features';
import { calcularSimilitud } from './similarity';

/**
 * Índice en memoria de prendas de referencia.
 * La persistencia y el aislamiento por comercio los provee la integración
 * (Cursor / base de datos). Este índice es un módulo puro de comparación.
 */
export class IndiceVisual {
  private referencias: PrendaReferencia[] = [];
  private config: ConfigMotor;

  constructor(config: Partial<ConfigMotor> = {}) {
    this.config = { ...CONFIG_POR_DEFECTO, ...config };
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

    const car = extraerCaracteristicas(norm.valor);
    if (!car.ok) return car;

    return {
      ok: true,
      valor: this.buscarConCaracteristicas(car.valor, t0),
    };
  }

  /**
   * Búsqueda directa con características ya extraídas.
   * Útil para reutilizar el resultado del alta de mercadería durante una venta.
   */
  buscarConCaracteristicas(
    car: CaracteristicasVisuales,
    t0: number = Date.now()
  ): ResultadoBusqueda {
    const candidatos: Candidato[] = this.referencias.map((ref) => ({
      referencia: ref,
      similitud: calcularSimilitud(car, ref.caracteristicas, this.config.pesos),
    }));

    candidatos.sort((a, b) => b.similitud.score - a.similitud.score);
    const top = candidatos.slice(0, this.config.maxCandidatos);

    const mejor = top.length > 0 ? top[0] : null;
    let sugerencia: ResultadoBusqueda['sugerencia'];
    let motivo: string;

    if (mejor && mejor.similitud.score >= this.config.umbralFuerte) {
      sugerencia = 'coincidencia_fuerte';
      motivo =
        'La foto coincide fuertemente con una prenda registrada. ' +
        'Confirmá que es la misma antes de asociarla.';
    } else if (mejor && mejor.similitud.score >= this.config.umbralDebil) {
      sugerencia = 'revisar_candidatos';
      motivo =
        'Hay prendas parecidas pero no se puede decidir automáticamente. ' +
        'Revisá las alternativas y confirmá cuál es.';
    } else {
      sugerencia = 'prenda_nueva';
      motivo =
        'No se encontraron coincidencias suficientes. ' +
        'Probablemente sea una prenda nueva.';
    }

    return {
      candidatos: top,
      mejor: sugerencia === 'prenda_nueva' ? null : mejor,
      sugerencia,
      motivo,
      proceso: {
        versionExtractor: VERSION_EXTRACTOR,
        tiempoMs: Date.now() - t0,
        candidatosEvaluados: this.referencias.length,
      },
    };
  }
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
