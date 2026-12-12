export type ConjuntoLaboratorio = 'calibracion' | 'evaluacion';
export type PresenciaLaboratorio = 'catalogo' | 'parecida' | 'fuera';

export type FotoLaboratorio = {
  id: string;
  ancho: number;
  alto: number;
};

export type ModeloLaboratorio = {
  id: string;
  nombre: string;
  conjunto: ConjuntoLaboratorio;
  presencia: PresenciaLaboratorio;
  nota: string;
  fotos: FotoLaboratorio[];
};

export type CandidatoVisible = {
  modeloId: string;
  nombre: string;
  fotoId: string;
  similitud: number;
  fotosAgrupadas: number;
  explicacion: string;
};

export type TiemposConsulta = {
  decodificacionMs: number;
  extraccionMs: number;
  busquedaMs: number;
  totalMs: number;
  heapMb: number;
};

export type ResumenConjunto = {
  pruebas: number;
  aciertosPrimero: number;
  aciertosTop3: number;
  ninguna: number;
  errores: number;
};

export const CONJUNTOS: ConjuntoLaboratorio[] = ['calibracion', 'evaluacion'];
export const PRESENCIAS: PresenciaLaboratorio[] = ['catalogo', 'parecida', 'fuera'];

export function esConjunto(valor: unknown): valor is ConjuntoLaboratorio {
  return valor === 'calibracion' || valor === 'evaluacion';
}

export function esPresencia(valor: unknown): valor is PresenciaLaboratorio {
  return valor === 'catalogo' || valor === 'parecida' || valor === 'fuera';
}
