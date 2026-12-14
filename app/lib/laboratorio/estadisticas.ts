import type { ResumenConjunto } from './tipos';

export type FilaPrueba = {
  conjunto: 'calibracion' | 'evaluacion';
  estado: 'pendiente' | 'cerrada';
  ninguna: boolean;
  modeloElegidoId: string | null;
  candidatos: { modeloId: string }[];
  error: string | null;
};

function vacio(): ResumenConjunto {
  return { pruebas: 0, aciertosPrimero: 0, aciertosTop3: 0, ninguna: 0, errores: 0 };
}

export function resumirPruebas(filas: FilaPrueba[]): {
  calibracion: ResumenConjunto;
  evaluacion: ResumenConjunto;
} {
  const salida = { calibracion: vacio(), evaluacion: vacio() };
  for (const fila of filas) {
    const destino = salida[fila.conjunto];
    if (fila.estado !== 'cerrada') continue;
    if (fila.error) {
      destino.errores += 1;
      continue;
    }
    destino.pruebas += 1;
    if (fila.ninguna) {
      destino.ninguna += 1;
      continue;
    }
    const tres = fila.candidatos.slice(0, 3).map((candidato) => candidato.modeloId);
    if (fila.modeloElegidoId && tres[0] === fila.modeloElegidoId) destino.aciertosPrimero += 1;
    if (fila.modeloElegidoId && tres.includes(fila.modeloElegidoId)) destino.aciertosTop3 += 1;
  }
  return salida;
}
