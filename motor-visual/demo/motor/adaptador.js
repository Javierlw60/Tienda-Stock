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
import { CONFIRMACION_HUMANA_OBLIGATORIA, FORMATO_DESCRIPTOR } from './types.js';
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
    const ofrecer = rb.sugerencia === 'coincidencia_fuerte' || rb.sugerencia === 'revisar_candidatos';
    const sugerencias                     = ofrecer
      ? rb.candidatos.slice(0, 3).map((c, indice) => ({
          modeloId: c.referencia.modeloId ?? c.referencia.id,
          varianteId: c.varianteId,
          score: c.similitud.score,
          estado: estadoDelPuesto(indice, rb.sugerencia),
          requiereConfirmacion: CONFIRMACION_HUMANA_OBLIGATORIA,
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
        }))
      : [];

    return {
      ok: true,
      valor: {
        sugerencia: rb.sugerencia,
        motivo: rb.motivo,
        requiereConfirmacion: CONFIRMACION_HUMANA_OBLIGATORIA,
        sugerencias,
        puntajeMaximo: rb.candidatos[0]?.similitud.score ?? null,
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
   * Consulta con un Blob. No traga el error: imagen inválida, catálogo vacío
   * y ausencia de coincidencias salen en campos distintos.
   * En Node, sin createImageBitmap, un Blob termina en IMAGEN_INVALIDA.
   * El servidor debe pasar ImageData a sugerirDetallado.
   */
  async sugerir(archivo      )                                          {
    return this.sugerirDetallado({ blob: archivo });
  }
}

/** Solo el primer modelo puede llevar la etiqueta fuerte. El resto queda para revisión. */
function estadoDelPuesto(
  indice        ,
  sugerenciaGlobal                    
)                     {
  if (indice === 0 && sugerenciaGlobal === 'coincidencia_fuerte') return 'coincidencia_fuerte';
  return 'revisar_candidatos';
}

/**
 * Punto de conexión con app/lib/inventario/motor.ts.
 * La app hace: `export const motorVisual = crearMotorVisualParaInventario();`
 * y obtiene la interfaz `MotorVisual` ya declarada por Cursor (sin modificar
 * app/ en esta fase).
 */
                                        
                                           
                                                   
                                                                                    
                                                                  
 

export function crearMotorVisualParaInventario(
  config                                                       = {}
)                        {
  const { catalogo, ...resto } = config;
  const motor = new MotorInventario(resto);
  if (catalogo) motor.sincronizar(catalogo);
  return {
    sincronizar: (items) => motor.sincronizar(items),
    cargarCatalogo: (dato) => motor.cargarCatalogo(dato),
    sugerirDetallado: (entrada) => motor.sugerirDetallado(entrada),
    sugerir: (archivo) => motor.sugerir(archivo),
  };
}

/** Procesa una foto del catálogo y devuelve el descriptor a persistir. */
export const precalcularDescriptor = procesarFoto;
