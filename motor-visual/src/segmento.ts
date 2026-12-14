/**
 * Separa la prenda del fondo sin un modelo entrenado.
 *
 * Las fotos del celular suelen dejar el cuarto en las esquinas y la prenda
 * hacia el centro. Un píxel entra como prenda si su color se aleja de las
 * medianas de las esquinas. Se conserva el componente grande que toca el
 * centro. Si la foto es un plano cerrado de la tela, o el recorte sale
 * demasiado chico o demasiado grande, se usa la imagen completa.
 */

import type { ImagenNormalizada } from './types';

const FRACCION_MINIMA = 0.12;
const FRACCION_MAXIMA = 0.96;

type Color = [number, number, number];

function distancia(a: Color, r: number, g: number, b: number): number {
  const dr = a[0] - r;
  const dg = a[1] - g;
  const db = a[2] - b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function medianaRegion(
  pixels: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Color | null {
  const rojos: number[] = [];
  const verdes: number[] = [];
  const azules: number[] = [];
  const xa = Math.max(0, Math.floor(x0));
  const ya = Math.max(0, Math.floor(y0));
  const xb = Math.min(width, Math.ceil(x1));
  const yb = Math.min(pixels.length / 4 / width, Math.ceil(y1));
  for (let y = ya; y < yb; y += 2) {
    for (let x = xa; x < xb; x += 2) {
      const i = (y * width + x) * 4;
      rojos.push(pixels[i]);
      verdes.push(pixels[i + 1]);
      azules.push(pixels[i + 2]);
    }
  }
  if (rojos.length < 8) return null;
  const medio = (valores: number[]) => {
    valores.sort((a, b) => a - b);
    return valores[Math.floor(valores.length / 2)];
  };
  return [medio(rojos), medio(verdes), medio(azules)];
}

function componenteCentral(marca: Uint8Array, width: number, height: number): Uint8Array | null {
  const x0 = Math.floor(width * 0.25);
  const x1 = Math.ceil(width * 0.75);
  const y0 = Math.floor(height * 0.25);
  const y1 = Math.ceil(height * 0.75);
  const visita = marca;
  let mejor: Uint8Array | null = null;
  let mejorCuenta = 0;

  for (let inicio = 0; inicio < visita.length; inicio++) {
    if (visita[inicio] !== 1) continue;
    const salida = new Uint8Array(width * height);
    const pila = [inicio];
    visita[inicio] = 2;
    let cuenta = 0;
    let tocaCentro = false;
    while (pila.length > 0) {
      const actual = pila.pop() as number;
      salida[actual] = 1;
      cuenta++;
      const x = actual % width;
      const y = (actual - x) / width;
      if (x >= x0 && x < x1 && y >= y0 && y < y1) tocaCentro = true;
      const vecinos = [
        x > 0 ? actual - 1 : -1,
        x + 1 < width ? actual + 1 : -1,
        y > 0 ? actual - width : -1,
        y + 1 < height ? actual + width : -1,
      ];
      for (const vecino of vecinos) {
        if (vecino >= 0 && visita[vecino] === 1) {
          visita[vecino] = 2;
          pila.push(vecino);
        }
      }
    }
    if (tocaCentro && cuenta > mejorCuenta) {
      mejor = salida;
      mejorCuenta = cuenta;
    }
  }

  const fraccion = mejorCuenta / (width * height);
  if (!mejor || fraccion < FRACCION_MINIMA || fraccion > FRACCION_MAXIMA) return null;
  return mejor;
}

/** 1 = prenda. null = no recortar. */
export function estimarMascara(img: ImagenNormalizada): Uint8Array | null {
  const { pixels, width, height } = img;
  if (width < 32 || height < 32) return null;
  const esquinas = [
    medianaRegion(pixels, width, 0, 0, width * 0.14, height * 0.14),
    medianaRegion(pixels, width, width * 0.86, 0, width, height * 0.14),
    medianaRegion(pixels, width, 0, height * 0.86, width * 0.14, height),
    medianaRegion(pixels, width, width * 0.86, height * 0.86, width, height),
  ].filter((color): color is Color => color !== null);
  if (esquinas.length < 2) return null;

  const marca = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      let alFondo = Number.POSITIVE_INFINITY;
      for (const esquina of esquinas) {
        alFondo = Math.min(alFondo, distancia(esquina, pixels[i], pixels[i + 1], pixels[i + 2]));
      }
      if (alFondo > 36) marca[y * width + x] = 1;
    }
  }
  return componenteCentral(marca, width, height);
}
