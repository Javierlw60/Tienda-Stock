export function centavosDeImporte(valor: number) {
  return Math.round(valor * 100);
}

export function textoDesdeCentavos(centavos: number) {
  const signo = centavos < 0 ? '-' : '';
  const absoluto = Math.abs(centavos);
  return `${signo}${Math.trunc(absoluto / 100)}.${String(absoluto % 100).padStart(2, '0')}`;
}

export function leerCentavosExactos(valor: string) {
  const limpio = valor.trim().replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return null;
  const [enteros, fraccion = ''] = limpio.split('.');
  const pesos = Number.parseInt(enteros, 10);
  const decimales = Number.parseInt((fraccion + '00').slice(0, 2), 10);
  if (!Number.isInteger(pesos) || !Number.isInteger(decimales)) return null;
  return pesos * 100 + decimales;
}

export function partirDosMedios(totalCentavos: number, segundoCentavos: number) {
  const total = Math.max(0, Math.trunc(totalCentavos));
  const segundo = Math.min(total, Math.max(0, Math.trunc(segundoCentavos)));
  return { primero: total - segundo, segundo };
}
