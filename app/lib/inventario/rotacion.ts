export type NivelRotacion = 'normal' | 'atencion' | 'prolongada';

export function diaDelComercio(zona = 'America/Argentina/Buenos_Aires', ahora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ahora);
}

export function textoDias(dias: number) {
  return dias === 1 ? '1 día' : `${dias} días`;
}

export function rotacion(fecha: string, umbral: number, hoy = diaDelComercio()) {
  const ingreso = Date.parse(`${fecha.slice(0, 10)}T12:00:00Z`);
  const actual = Date.parse(`${hoy.slice(0, 10)}T12:00:00Z`);
  const dias = Number.isNaN(ingreso) || Number.isNaN(actual) ? 0 : Math.max(0, Math.round((actual - ingreso) / 86_400_000));
  const limite = Math.max(umbral, 1);
  const nivel: NivelRotacion = dias >= limite * 2 ? 'prolongada' : dias >= limite ? 'atencion' : 'normal';
  return { dias, nivel, texto: textoDias(dias) };
}

export const AYUDA_ROTACION =
  'Cuenta los días desde el ingreso. Muestra la antigüedad de la unidad; no calcula las ventas.';
