export type Medio = 'efectivo' | 'debito' | 'credito' | 'transferencia' | 'billetera_virtual';

function centavos(importe: number) {
  return Math.round(importe * 100);
}

export function repartirProporcional(
  total: number,
  pagos: { medio: string; importe: number }[],
): { medio: Medio; importe: number }[] {
  const totalCentavos = centavos(total);
  const bases = pagos.map((pago) => Math.max(0, centavos(Number(pago.importe))));
  const base = bases.reduce((suma, parte) => suma + parte, 0);
  if (totalCentavos <= 0 || base <= 0 || pagos.length === 0) return [];

  const pisos = bases.map((parte) => Math.floor((totalCentavos * parte) / base));
  const restos = bases.map((parte, indice) => ({
    indice,
    resto: (totalCentavos * parte) % base,
  }));
  let faltan = totalCentavos - pisos.reduce((suma, parte) => suma + parte, 0);
  restos.sort((a, b) => b.resto - a.resto || a.indice - b.indice);
  for (const item of restos) {
    if (faltan <= 0) break;
    pisos[item.indice] += 1;
    faltan -= 1;
  }

  return pagos
    .map((pago, indice) => ({
      medio: pago.medio as Medio,
      importe: pisos[indice] / 100,
    }))
    .filter((parte) => parte.importe > 0);
}
