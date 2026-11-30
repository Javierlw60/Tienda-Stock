/**
 * Motor Visual Tienda-Stock — API pública del módulo.
 *
 * Módulo independiente para reconocimiento visual de prendas.
 * Sin dependencias externas. Sin acceso a BD, auth ni inventario.
 *
 * Uso típico:
 *   import { IndiceVisual, procesarFoto } from './motor-visual';
 *   const indice = new IndiceVisual();
 *   indice.agregar({ id: 'pieza-1', caracteristicas: await procesarFoto(foto) });
 *   const resultado = await indice.buscar(nuevaFoto);
 */

export * from './types';
export {
  normalizarImagen,
  aEscalaDeGrises,
} from './preprocess';
export {
  extraerCaracteristicas,
  calcularPHash,
  calcularHistogramaColor,
  calcularMomentosColor,
  calcularHistogramaGradientes,
  calcularColoresDominantes,
  distanciaHamming,
  VERSION_EXTRACTOR,
} from './features';
export {
  calcularSimilitud,
  similitudHash,
  similitudColor,
  similitudGradientes,
  similitudMomentos,
} from './similarity';
export {
  IndiceVisual,
  procesarFoto,
  compararCaracteristicas,
} from './matcher';
