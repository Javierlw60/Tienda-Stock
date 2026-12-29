export type Medio = 'efectivo' | 'debito' | 'credito' | 'transferencia' | 'billetera_virtual';

function centavos(importe: number) {
  return BigInt(Math.round(importe * 100));
}

export function repartirProporcional(
  total: number,
  pagos: { medio: string; importe: number }[],
): { medio: Medio; importe: number }[] {
  const agrupados = new Map<string, bigint>();
  for (const pago of pagos) {
    const base = centavos(Number(pago.importe));
    if (base <= 0n) continue;
    agrupados.set(pago.medio, (agrupados.get(pago.medio) ?? 0n) + base);
  }
  const medios = [...agrupados.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const bases = medios.map((medio) => agrupados.get(medio) ?? 0n);
  const totalCentavos = centavos(total);
  const base = bases.reduce((suma, parte) => suma + parte, 0n);
  if (totalCentavos <= 0n || base <= 0n || medios.length === 0) return [];

  const pisos = bases.map((parte) => (totalCentavos * parte) / base);
  const restos = bases.map((parte, indice) => ({
    indice,
    resto: (totalCentavos * parte) % base,
    medio: medios[indice],
  }));
  let faltan = totalCentavos - pisos.reduce((suma, parte) => suma + parte, 0n);
  restos.sort((a, b) => {
    if (a.resto !== b.resto) return a.resto > b.resto ? -1 : 1;
    return a.medio < b.medio ? -1 : a.medio > b.medio ? 1 : 0;
  });
  for (const item of restos) {
    if (faltan <= 0n) break;
    pisos[item.indice] += 1n;
    faltan -= 1n;
  }

  return medios
    .map((medio, indice) => ({
      medio: medio as Medio,
      importe: Number(pisos[indice]) / 100,
    }))
    .filter((parte) => parte.importe > 0);
}
