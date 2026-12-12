/**
 * Motor Visual Tienda-Stock — Tipos públicos
 *
 * Módulo independiente de reconocimiento visual de prendas.
 * Sin dependencias externas. Sin acceso a base de datos, auth ni inventario.
 * Diseñado para integrarse después con Cursor (Fase 2: inventario).
 */

// ─── Imagen ────────────────────────────────────────────────────────

/** Imagen normalizada lista para extraer características. */
                                    
                                     
                            
                
                 
 

/** Entrada del usuario: File, Blob o ImageData (según entorno). */
                                                                                 

// ─── Características ───────────────────────────────────────────────

/** Hash perceptual (pHash DCT, 64 bits). */
                                    

/** Histograma de color en espacio HSV (normalizado a suma 1). */
                                  
                         
                      
                               
                      
                           
                      
 

/** Momentos de color: media y desvío por canal. */
                                
                                                 
                                                    
 

/** Histograma de orientación de gradientes (textura/forma). */
                                       
                                                            
 

/**
 * Descriptor de layout espacial 3×3 (ver src/layout.ts).
 * 9 celdas × 3 dimensiones (mediaR, mediaG, mediaB),
 * normalizado por norma L2.
 */
                                   
                       
 

/** Conjunto completo de características de una imagen. */
                                          
                                                            
                  
                                                                          
                         
                       
                                   
                               
                                             
                                          
                           
                                                        
                              
 

// ─── Similitud ─────────────────────────────────────────────────────

                                    
                                                                  
                
                                                    
                                                         
                                                                
                                                          
                                                                
 

// ─── Referencias y candidatos ──────────────────────────────────────

/** Una prenda de referencia registrada (por el comerciante). */
                                   
             
                                                                                
                           
     
                                                                           
                                                             
     
                             
                                      
                                           
                                                                                            
              
                       
                            
                   
                   
                     
    
 

/** Candidato devuelto por la búsqueda. */
                            
                               
                               
                                                                     
                      
     
                                                                              
                                                                                 
                                                                            
     
                            
                                                              
                         
 

/** Decisión sugerida. El comerciante siempre puede confirmar o rechazar. */
                                
                         
                        
                  
                     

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
 * 3: se retiró el vector combinado. No participaba del ranking y aceptaba
 * arreglos de cualquier largo. El formato 2 se regenera desde la foto.
 */
export const FORMATO_DESCRIPTOR = 3;

/** Resultado de una búsqueda de coincidencias. */
                                    
                                          
                          
                                                              
                          
                                                                                
                                 
                                         
                 
                                                                    
                             
                               
            
                             
                                                                     
                              
                                                                         
                               
                                                          
                             
                                         
                     
                                
    
 

// ─── Configuración ─────────────────────────────────────────────────

                              
                                                        
                       
                                       
                        
                                                 
                       
                                                                           
                      
     
                               
                                                                               
                                                                          
     
          
                 
                  
                       
                     
                   
    
     
                                                                      
                                                                          
                                                                           
                                                                  
     
                       
 

/**
 * Configuración por defecto.
 * Los pesos equivalen al "Motor C" evaluado en la Fase 2A.2 (0.70 × motor
 * clásico + 0.30 × layout 3×3) y son PROVISIONALES.
 */
export const CONFIG_POR_DEFECTO              = {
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

                        
                                                  
                                               
                                                     
                                                        
                                                                                
                                                     
                                                     
                                                       

                          
                          
                                     
