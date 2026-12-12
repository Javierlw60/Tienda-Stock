/**
 * Motor Visual Tienda-Stock — API pública del módulo.
 *
 * Módulo independiente para reconocimiento visual de prendas.
 * Sin dependencias externas. Sin acceso a BD, auth ni inventario.
 *
 * Uso típico:
 *   import { IndiceVisual, procesarFoto } from './motor-visual.js';
 *   const indice = new IndiceVisual();
 *   indice.agregar({ id: 'pieza-1', caracteristicas: await procesarFoto(foto) });
 *   const resultado = await indice.buscar(nuevaFoto);
 *
 * Integración con el inventario: ver src/adaptador.ts y
 * MOTOR-VISUAL-INTEGRACION.md.
 */

export * from './types.js';
export {
  normalizarImagen,
  aEscalaDeGrises,
} from './preprocess.js';
export {
  extraerCaracteristicas,
  calcularPHash,
  calcularHistogramaColor,
  calcularMomentosColor,
  calcularHistogramaGradientes,
  calcularColoresDominantes,
  distanciaHamming,
  BITS_PHASH,
  VERSION_EXTRACTOR,
} from './features.js';
export {
  calcularDescriptorLayout,
  similitudLayout,
  normalizarL2,
  LADO_GRILLA,
  DIMS_POR_CELDA,
  DIMS_LAYOUT,
} from './layout.js';
export {
  calcularSimilitud,
  similitudHash,
  similitudColor,
  similitudGradientes,
  similitudMomentos,
} from './similarity.js';
export {
  serializarCaracteristicas,
  deserializarCaracteristicas,
  serializarCatalogo,
  deserializarCatalogo,
  requiereRegeneracion,
} from './serializacion.js';
             
                        
                      
                          
                      
                            
                            
export {
  IndiceVisual,
  procesarFoto,
  compararCaracteristicas,
} from './matcher.js';
export {
  MotorInventario,
  crearMotorVisualParaInventario,
  precalcularDescriptor,
} from './adaptador.js';
             
               
                   
                      
                        
                        
