// Punto de integración del motor visual de MiMo.
// La rama mimo/02-motor-visual no se modifica desde aquí.
// Mientras motorVisual sea null, el ingreso pide el modelo a mano.

export interface SugerenciaDeModelo {
  modeloId: string;
  confianza: number;
}

export interface MotorVisual {
  sugerir(archivo: Blob): Promise<SugerenciaDeModelo[]>;
}

export const motorVisual: MotorVisual | null = null;
