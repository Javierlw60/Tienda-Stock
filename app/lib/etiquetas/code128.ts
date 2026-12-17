// Anchos de barra y espacio de Code 128, según ISO/IEC 15417.
// El último símbolo es la parada. Los internos de Tienda-Stock usan el juego B.
const PATRONES = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
] as const;

const INICIO_B = 104;
const PARADA = 106;
const ZONA = 10;

export type Simbolo128 = {
  bits: string;
  modulos: number;
  simbolos: number[];
};

function expandir(patron: string) {
  let bits = '';
  let barra = true;
  for (const cifra of patron) {
    bits += (barra ? '1' : '0').repeat(Number(cifra));
    barra = !barra;
  }
  return bits;
}

export function codificarCode128(texto: string): Simbolo128 {
  if (!/^[\x20-\x7E]{1,20}$/.test(texto)) {
    throw new Error('El código interno no entra en Code 128.');
  }
  const valores = [...texto].map((caracter) => caracter.charCodeAt(0) - 32);
  let suma = INICIO_B;
  valores.forEach((valor, indice) => {
    suma += valor * (indice + 1);
  });
  const control = suma % 103;
  const simbolos = [INICIO_B, ...valores, control, PARADA];
  let bits = '0'.repeat(ZONA);
  for (const simbolo of simbolos) bits += expandir(PATRONES[simbolo]);
  bits += '0'.repeat(ZONA);
  return { bits, modulos: bits.length, simbolos };
}

function corridas(bits: string) {
  const series: number[] = [];
  let indice = 0;
  while (indice < bits.length && bits[indice] === '0') indice += 1;
  while (indice < bits.length) {
    const actual = bits[indice];
    let largo = 0;
    while (indice < bits.length && bits[indice] === actual) {
      largo += 1;
      indice += 1;
    }
    if (actual === '0' && indice >= bits.length) break;
    series.push(largo);
  }
  return series;
}

function coincide(series: number[], desde: number, patron: string) {
  if (desde + patron.length > series.length) return false;
  for (let indice = 0; indice < patron.length; indice += 1) {
    if (series[desde + indice] !== Number(patron[indice])) return false;
  }
  return true;
}

export function decodificarCode128(bits: string) {
  const series = corridas(bits);
  const simbolos: number[] = [];
  let cursor = 0;
  while (cursor < series.length) {
    if (coincide(series, cursor, PATRONES[PARADA])) {
      simbolos.push(PARADA);
      break;
    }
    const hallado = PATRONES.findIndex((patron, indice) => indice < PARADA && coincide(series, cursor, patron));
    if (hallado < 0) return null;
    simbolos.push(hallado);
    cursor += PATRONES[hallado].length;
  }
  if (simbolos[0] !== INICIO_B || simbolos.at(-1) !== PARADA || simbolos.length < 4) return null;
  const datos = simbolos.slice(1, -2);
  const control = simbolos.at(-2);
  let suma = INICIO_B;
  datos.forEach((valor, indice) => {
    suma += valor * (indice + 1);
  });
  if (control !== suma % 103) return null;
  if (datos.some((valor) => valor < 0 || valor > 94)) return null;
  return datos.map((valor) => String.fromCharCode(valor + 32)).join('');
}

export function anchoDeModulo(anchoMm: number, margenMm: number, texto: string) {
  const utiles = anchoMm - margenMm * 2;
  const { modulos } = codificarCode128(texto);
  return utiles / modulos;
}
