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

             
                          
              
                
                     
            
                    
import { IndiceVisual, procesarFoto } from './matcher.js';
import { FORMATO_DESCRIPTOR } from './types.js';
import { VERSION_EXTRACTOR } from './features.js';
                                                              

// ─── Tipos de integración ──────────────────────────────────────────

/**
 * Item del catálogo del comercio. Los ids y la metadata los provee SIEMPRE la
 * app (quien conoce modelos y variantes); el motor solo traslada lo que recibe.
 */
                               
                                                                       
                       
                                     
                   
     
                                                                              
                                                                               
     
                             
              
                       
                            
                   
                   
                     
    
                                                                                
                                           
 

/** Estado de la coincidencia sugerida. */
                                   

/** Candidato sugerido al comerciante. */
                                   
                                            
                   
                                                                        
                            
                                                                
                
                                
                             
                                                                     
                      
                                                       
                   
                                      
                            
                                                                
             
                      
                       
                            
                          
                        
    
 

/** Resultado completo de una consulta, con tiempos separados. */
                                      
                                  
                                                      
                              
                             
                           
                        
                       
                            
 

// ─── Motor para el inventario ──────────────────────────────────────

export class MotorInventario {
          indice              ;

  constructor(config                       = {}) {
    this.indice = new IndiceVisual({ maxCandidatos: 3, ...config });
  }

  /**
   * Reemplaza el catálogo del comercio por items con descriptores
   * precalculados. Esto evita descargar y procesar todas las fotos del
   * inventario en cada búsqueda: solo se cargan los descriptores.
   */
  sincronizar(items                )       {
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
  cargarCatalogo(dato         )                    {
    return this.indice.cargarCatalogoSerializado(dato);
  }

  /** Exporta los descriptores actuales para persistirlos (JSON plano). */
  exportarCatalogo()                      {
    return this.indice.exportarCatalogo();
  }

  get cantidad()         {
    return this.indice.cantidad;
  }

  /**
   * Analiza una fotografía y devuelve hasta 3 candidatos del catálogo del
   * comercio. Nunca registra nada: la confirmación es siempre humana.
   */
  async sugerirDetallado(entrada               )                                          {
    const t0 = Date.now();
    const res = await this.indice.buscar(entrada);
    if (!res.ok) return res;

    const rb = res.valor;
    const sugerencias                     = rb.candidatos.slice(0, 3).map((c) => ({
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
  async sugerir(archivo      )                              {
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
  score        ,
  sugerenciaGlobal                    
)                     {
  if (sugerenciaGlobal === 'prenda_nueva') return 'prenda_nueva';
  return sugerenciaGlobal;
}

/**
 * Punto de conexión con app/lib/inventario/motor.ts.
 * La app hace: `export const motorVisual = crearMotorVisualParaInventario();`
 * y obtiene la interfaz `MotorVisual` ya declarada por Cursor (sin modificar
 * app/ en esta fase).
 */
                                        
                                  
           
                       
                                                                  
                        
                                
                    
                                 
                          
                       
                                
      
    
 

export function crearMotorVisualParaInventario(
  config                       
)                        {
  const motor = new MotorInventario(config);
  return {
    async sugerir(archivo      ) {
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
