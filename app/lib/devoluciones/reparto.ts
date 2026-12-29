export type Medio = 'efectivo' | 'debito' | 'credito' | 'transferencia' | 'billetera_virtual';

export function repartirProporcional(
  total: number,
  pagos: { medio: string; importe: number }[],
): { medio: Medio; importe: number }[] {
  const base = pagos.reduce((suma, pago) => suma + pago.importe, 0);
  if (total <= 0 || base <= 0 || pagos.length === 0) return [];
  const partes = pagos.map((pago) => ({
    medio: pago.medio as Medio,
    importe: Math.round((total * pago.importe) / base * 100) / 100,
  }));
  const suma = partes.slice(0, -1).reduce((acc, parte) => acc + parte.importe, 0);
  partes[partes.length - 1].importe = Math.round((total - suma) * 100) / 100;
  return partes.filter((parte) => parte.importe > 0);
}
