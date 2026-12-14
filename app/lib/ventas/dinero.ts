export const MEDIOS = [
  { id: 'efectivo', nombre: 'Efectivo' },
  { id: 'debito', nombre: 'Débito' },
  { id: 'credito', nombre: 'Crédito' },
  { id: 'transferencia', nombre: 'Transferencia' },
  { id: 'billetera_virtual', nombre: 'Billetera virtual' },
] as const;

export type MedioPago = (typeof MEDIOS)[number]['id'];

export function nombreMedio(medio: string) {
  return MEDIOS.find((item) => item.id === medio)?.nombre ?? medio;
}

export function centavos(valor: string | number | null | undefined) {
  if (valor === null || valor === undefined || valor === '') return 0;
  const texto = String(valor).trim().replace(',', '.');
  const negativo = texto.startsWith('-');
  const limpio = texto.replace('-', '');
  const [entero, fraccion = ''] = limpio.split('.');
  const pesos = Number.parseInt(entero || '0', 10);
  const decimales = Number.parseInt((fraccion + '00').slice(0, 2), 10);
  if (Number.isNaN(pesos) || Number.isNaN(decimales)) return 0;
  return (negativo ? -1 : 1) * (pesos * 100 + decimales);
}

export function textoImporte(valor: number) {
  const negativo = valor < 0;
  const absoluto = Math.abs(valor);
  return `${negativo ? '-' : ''}${Math.trunc(absoluto / 100)}.${String(absoluto % 100).padStart(2, '0')}`;
}

export function pesos(valor: string | number | null | undefined) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(centavos(valor) / 100);
}

export function descuentoDe(base: number, tipo: string, valor: string) {
  if (tipo === 'porcentaje') {
    const porcentaje = Number(valor || 0);
    if (porcentaje <= 0) return 0;
    return Math.min(base, Math.round((base * porcentaje) / 100));
  }
  if (tipo === 'importe') return Math.min(base, Math.max(0, centavos(valor)));
  return 0;
}

export function fechaLocal(valor: string, zona: string) {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', {
    timeZone: zona || 'America/Argentina/Buenos_Aires',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(fecha);
}
