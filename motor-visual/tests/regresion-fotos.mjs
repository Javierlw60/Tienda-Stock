/**
 * Regresión con las fotos ya existentes en el laboratorio y en la auditoría.
 * No descarga nada y no modifica los archivos.
 *
 * node --import ./tests/ts-loader.mjs tests/regresion-fotos.mjs
 *
 * Si faltan las fotos o sharp, el proceso termina con error.
 * Los números son de este conjunto chico. No son una precisión de producción.
 */
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const LAB = process.env.FOTOS_LAB;
const WIKI = process.env.FOTOS_WIKI;
if (!LAB || !WIKI) {
  console.error('Definí FOTOS_LAB y FOTOS_WIKI. Sin esas fotos esta regresión no puede pasar.');
  process.exit(1);
}

const paqueteSharp = process.env.SHARP_PACKAGE;
if (!paqueteSharp) {
  console.error('Definí SHARP_PACKAGE con el package.json que ya tiene sharp instalado. No se instala nada.');
  process.exit(1);
}
let sharp;
try {
  const require = createRequire(paqueteSharp);
  sharp = require('sharp');
} catch (error) {
  console.error('No se pudo cargar sharp desde el paquete indicado.');
  console.error(error.message);
  process.exit(1);
}

const { IndiceVisual, extraerCaracteristicas, normalizarImagen } = await import('../src/index.ts');

function exigir(ruta) {
  if (!existsSync(ruta)) {
    console.error(`FALTA la fotografía ${ruta}`);
    process.exit(1);
  }
}

async function carDe(ruta, transformar) {
  exigir(ruta);
  let pipeline = sharp(ruta).rotate();
  if (transformar) pipeline = transformar(pipeline);
  const { data, info } = await pipeline.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const norm = await normalizarImagen({
    data: Uint8ClampedArray.from(data),
    width: info.width,
    height: info.height,
  });
  if (!norm.ok) {
    console.error(ruta, norm.error.codigo);
    process.exit(1);
  }
  const car = extraerCaracteristicas(norm.valor);
  if (!car.ok) {
    console.error(ruta, car.error.codigo);
    process.exit(1);
  }
  return car.valor;
}

const poncho = await carDe(join(LAB, 'poncho-crudo.jpg'));
const beige = await carDe(join(LAB, 'remera-beige.jpg'));
const solo = new IndiceVisual();
solo.agregar({ id: 'poncho', modeloId: 'poncho-crudo', caracteristicas: poncho });
const uno = solo.buscarConCaracteristicas(beige);
console.log(`un solo modelo poncho←remera: ${uno.sugerencia} score=${uno.candidatos[0].similitud.score.toFixed(3)} confirma=${uno.requiereConfirmacion}`);
if (uno.sugerencia === 'coincidencia_fuerte' || uno.requiereConfirmacion !== true) {
  console.error('FALLO: un catálogo de un modelo no puede identificar una prenda distinta');
  process.exit(1);
}

const nombres = [
  'remera-blanca.jpg', 'remera-negra.jpg', 'remera-verde.jpg', 'remera-beige.jpg', 'remera-estampada.jpg',
  'jean-clasico.jpg', 'jean-parches.jpg', 'campera-negra.jpg', 'campera-terracota.jpg', 'campera-jean.jpg',
  'camisa-azul.jpg', 'camisa-celeste.jpg', 'buzo-gris.jpg', 'vestido-celeste.jpg', 'pollera-negra.jpg',
  'short-azul.jpg', 'poncho-crudo.jpg', 'traje-azul.jpg',
];
const lab = [];
for (const nombre of nombres) {
  lab.push({ nombre, car: await carDe(join(LAB, nombre)) });
}
let fuertes = 0;
for (const q of lab) {
  const indice = new IndiceVisual();
  for (const c of lab) {
    if (c.nombre === q.nombre) continue;
    indice.agregar({ id: c.nombre, modeloId: c.nombre, caracteristicas: c.car });
  }
  const res = indice.buscarConCaracteristicas(q.car);
  if (res.sugerencia === 'coincidencia_fuerte') fuertes += 1;
  if (res.requiereConfirmacion !== true) {
    console.error('FALLO: falta confirmación', q.nombre);
    process.exit(1);
  }
}
console.log(`laboratorio 18 prendas distintas: coincidencias_fuertes=${fuertes}/18`);
if (fuertes !== 0) {
  console.error('FALLO: una prenda distinta quedó como coincidencia fuerte');
  process.exit(1);
}

const estampada = await carDe(join(LAB, 'remera-estampada.jpg'), (p) => p.modulate({ brightness: 1.35 }));
const indiceLuz = new IndiceVisual();
for (const c of lab) indiceLuz.agregar({ id: c.nombre, modeloId: c.nombre, caracteristicas: c.car });
const luz = indiceLuz.buscarConCaracteristicas(estampada);
const pos = luz.candidatos.findIndex((c) => c.referencia.id === 'remera-estampada.jpg') + 1;
console.log(`remera estampada con brillo: puesto=${pos || 'fuera'} estado=${luz.sugerencia} mejor=${luz.candidatos[0]?.referencia.id} ${luz.candidatos[0]?.similitud.score.toFixed(3)}`);
if (luz.sugerencia === 'coincidencia_fuerte') {
  console.error('FALLO: el cambio de luz no puede cerrarse como identificación');
  process.exit(1);
}

const j1 = await carDe(join(WIKI, '07-jeans-vista1.jpg'));
const j2 = await carDe(join(WIKI, '08-jeans-vista2.jpg'));
const refajo = await carDe(join(WIKI, '11-refajo.jpg'));
const jeans = new IndiceVisual();
jeans.agregar({ id: 'vista2', modeloId: 'jeans-tommy', caracteristicas: j2 });
jeans.agregar({ id: 'refajo', modeloId: 'refajo-1900', caracteristicas: refajo });
const par = jeans.buscarConCaracteristicas(j1);
console.log(`jeans vista1: mejor=${par.candidatos[0]?.referencia.modeloId} ${par.candidatos[0]?.similitud.score.toFixed(3)} estado=${par.sugerencia} confirma=${par.requiereConfirmacion}`);
if (par.candidatos[0]?.referencia.modeloId !== 'jeans-tommy' || par.requiereConfirmacion !== true) {
  console.error('FALLO: el par de jeans no quedó primero o se perdió la confirmación');
  process.exit(1);
}

console.log('regresion-fotos OK (conjunto chico, sin porcentaje de producción)');
