/**
 * Prueba de humo: el código TypeScript canónico carga y funciona en Node.
 * Ejecutar: node --import ./tests/ts-loader.mjs tests/smoke.mjs
 */

import {
  extraerCaracteristicas,
  calcularSimilitud,
  CONFIG_POR_DEFECTO,
  FORMATO_DESCRIPTOR,
  VERSION_EXTRACTOR,
  DIMS_LAYOUT,
} from '../src/index.ts';

const w = 64, h = 64;
const data = new Uint8ClampedArray(w * h * 4);
for (let y = 0; y < h; y++) {
  for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    data[i] = x * 4;
    data[i + 1] = y * 4;
    data[i + 2] = 128;
    data[i + 3] = 255;
  }
}

const car = extraerCaracteristicas({ pixels: data, width: w, height: h });
if (!car.ok) {
  console.error('FALLO extracción:', car.error);
  process.exit(1);
}
const sim = calcularSimilitud(car.valor, car.valor, CONFIG_POR_DEFECTO.pesos);
console.log('OK — extractor:', VERSION_EXTRACTOR, '| formato:', FORMATO_DESCRIPTOR);
console.log('layout dims:', car.valor.layout.celdas.length, '(esperado', DIMS_LAYOUT + ')');
console.log('auto-similitud:', sim.score.toFixed(4), '| layout:', sim.scoreLayout.toFixed(4));
if (Math.abs(sim.score - 1) > 1e-6) {
  console.error('FALLO: la auto-similitud debe ser 1');
  process.exit(1);
}
console.log('smoke OK');
