export type NivelRotacion = 'normal' | 'atencion' | 'prolongada';

export function rotacion(fecha: string, umbral: number, hoy = new Date()) {
  const ingreso = new Date(`${fecha.slice(0, 10)}T12:00:00`);
  const dias = Number.isNaN(ingreso.getTime())
    ? 0
    : Math.max(0, Math.floor((hoy.getTime() - ingreso.getTime()) / 86_400_000));
  const limite = Math.max(umbral, 1);
  const nivel: NivelRotacion = dias >= limite * 2 ? 'prolongada' : dias >= limite ? 'atencion' : 'normal';
  const texto =
    nivel === 'prolongada' ? 'Permanencia prolongada' : nivel === 'atencion' ? 'Requiere atención' : 'Rotación normal';
  return { dias, nivel, texto };
}

export const AYUDA_ROTACION =
  'Se mira por los días que la prenda lleva en la tienda. Todavía no hay ventas para medir la rotación real.';
