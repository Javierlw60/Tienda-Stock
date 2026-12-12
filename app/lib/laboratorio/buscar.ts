import { IndiceVisual } from '../../../motor-visual/src/index';
import type { CaracteristicasVisuales, ResultadoBusqueda } from '../../../motor-visual/src/types';

export type ItemBusqueda = {
  id: string;
  modeloId: string;
  nombre: string;
  caracteristicas: CaracteristicasVisuales;
};

export function buscarModelos(
  consulta: CaracteristicasVisuales,
  items: ItemBusqueda[],
): { resultado: ResultadoBusqueda; busquedaMs: number } {
  const inicio = performance.now();
  const indice = new IndiceVisual();
  for (const item of items) {
    indice.agregar({
      id: item.id,
      modeloId: item.modeloId,
      caracteristicas: item.caracteristicas,
      metadata: { nombreGenerico: item.nombre },
    });
  }
  const resultado = indice.buscarConCaracteristicas(consulta);
  return { resultado, busquedaMs: performance.now() - inicio };
}
