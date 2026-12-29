import { intervaloDeslizadorCentavos } from './intervalo-deslizador';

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

export function posicionesDeslizador(
  totalCentavos: number,
  medioPrimero: string,
  medioSegundo: string,
  intervalo = intervaloDeslizadorCentavos(),
) {
  const total = Math.max(0, Math.trunc(totalCentavos));
  if (total <= 0) return [0];
  if (total < intervalo || intervalo <= 1) {
    return Array.from({ length: total + 1 }, (_, indice) => indice);
  }

  const posiciones = new Set<number>([0, total]);
  const efectivoPrimero = medioPrimero === 'efectivo';
  const efectivoSegundo = medioSegundo === 'efectivo';

  if (efectivoPrimero !== efectivoSegundo) {
    for (let efectivo = 0; efectivo <= total; efectivo += intervalo) {
      posiciones.add(efectivoSegundo ? efectivo : total - efectivo);
    }
  } else {
    for (let primero = 0; primero <= total; primero += intervalo) {
      posiciones.add(total - primero);
    }
  }

  return [...posiciones].sort((a, b) => a - b);
}

export function indiceDeslizador(posiciones: number[], segundoCentavos: number) {
  let mejor = 0;
  let distancia = Number.POSITIVE_INFINITY;
  posiciones.forEach((valor, indice) => {
    const actual = Math.abs(valor - segundoCentavos);
    if (actual < distancia) {
      distancia = actual;
      mejor = indice;
    }
  });
  return mejor;
}
