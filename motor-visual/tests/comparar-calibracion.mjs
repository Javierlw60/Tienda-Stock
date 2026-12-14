/**
 * Compara el extractor 2.1.0 congelado con el vigente.
 * Las fotos reales son calibración, no una precisión de producción.
 * Si no están en evidencias, solo corre los casos sintéticos.
 *
 * node --import ./tests/ts-loader.mjs tests/comparar-calibracion.mjs
 */
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { extraerCaracteristicas, calcularSimilitud, CONFIRMACION_HUMANA_OBLIGATORIA, IndiceVisual } from '../src/index.ts';
import { extraerCaracteristicas as extraerAnterior } from '../anterior/features.ts';
import { calcularSimilitud as similitudAnterior } from '../anterior/similarity.ts';
import { normalizarImagen } from '../src/preprocess.ts';

const aqui = dirname(fileURLToPath(import.meta.url));
const fotosDir = join(aqui, '../../evidencias/laboratorio/capturas/007_2026-12-13_21-04/referencias');
const grupos = {
  boxer: [
    '6879b85c-6e3e-405c-b197-4c79624f69f2',
    '99cad94f-efb6-4cb3-afea-ab19b9e98494',
    'afbe4579-5bb6-4289-bc00-c49c3e639303',
  ],
  remera: [
    '3e67b672-d6fd-48dd-858b-b3d0e04b986e',
    '778370f7-f84e-44ff-95c4-80b67a2270dd',
    '0371b6ca-2da2-41aa-a49f-e6ae166b9c0c',
  ],
};

let fallos = 0;
function ok(condicion, mensaje) {
  if (condicion) console.log(`OK ${mensaje}`);
  else {
    fallos += 1;
    console.error(`FALLO ${mensaje}`);
  }
}

function imagen(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fn(x, y);
      const i = (y * w + x) * 4;
      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
      data[i + 3] = 255;
    }
  }
  return { pixels: data, width: w, height: h };
}

function prenda(color, fondo, forma) {
  return imagen(160, 160, (x, y) => {
    const ancho = forma === 'corta' ? 46 : 58;
    const alto = forma === 'corta' ? 36 : 70;
    const dentro = Math.abs(x - 80) < ancho && Math.abs(y - 84) < alto;
    return dentro ? color : fondo;
  });
}

function extraer(img) {
  const r = extraerCaracteristicas(img);
  if (!r.ok) throw new Error(r.error.detalle);
  return r.valor;
}

const verde = extraer(prenda([90, 140, 70], [70, 70, 74], 'corta'));
const verdeOtra = extraer(prenda([100, 150, 78], [80, 78, 76], 'corta'));
const gris = extraer(prenda([150, 148, 142], [210, 210, 205], 'larga'));
const misma = calcularSimilitud(verde, verdeOtra, { hash: 0.105, color: 0.28, gradientes: 0.175, momentos: 0.14, layout: 0.3 });
const distinta = calcularSimilitud(verde, gris, { hash: 0.105, color: 0.28, gradientes: 0.175, momentos: 0.14, layout: 0.3 });
ok(misma.score > distinta.score, `la prenda parecida queda arriba (${misma.score.toFixed(3)} > ${distinta.score.toFixed(3)})`);
ok(misma.score - distinta.score >= 0.08, `la separación sintética es clara (${(misma.score - distinta.score).toFixed(3)})`);

const indice = new IndiceVisual();
indice.agregar({ id: 'v', modeloId: 'verde', caracteristicas: verde });
indice.agregar({ id: 'g', modeloId: 'gris', caracteristicas: gris });
const busqueda = indice.buscarConCaracteristicas(verdeOtra);
ok(busqueda.requiereConfirmacion === CONFIRMACION_HUMANA_OBLIGATORIA, 'sigue pidiendo confirmación humana');
ok(busqueda.mejor?.referencia.modeloId === 'verde', `prioriza el modelo correcto (${busqueda.mejor?.referencia.modeloId})`);

const presentes = Object.values(grupos).flat().every((id) => existsSync(join(fotosDir, `${id}.webp`)));
if (!presentes) {
  console.log('Sin las fotos de calibración en evidencias. Se omite la comparación real.');
} else {
  const require = createRequire(join(aqui, '../../app/package.json'));
  const sharp = require('sharp');
  const cache = new Map();
  for (const id of Object.values(grupos).flat()) {
    const buffer = readFileSync(join(fotosDir, `${id}.webp`));
    const { data, info } = await sharp(buffer).rotate().ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const pixels = new Uint8ClampedArray(data.byteLength);
    pixels.set(data);
    const normal = await normalizarImagen({ data: pixels, width: info.width, height: info.height, colorSpace: 'srgb' });
    if (!normal.ok) throw new Error(normal.error.detalle);
    const nuevo = extraerCaracteristicas(normal.valor);
    const viejo = extraerAnterior(normal.valor);
    if (!nuevo.ok || !viejo.ok) throw new Error('no se pudo extraer una foto real');
    cache.set(id, { nuevo: nuevo.valor, viejo: viejo.valor });
  }

  const pesos = { hash: 0.105, color: 0.28, gradientes: 0.175, momentos: 0.14, layout: 0.3 };
  const modeloDe = (id) => (grupos.boxer.includes(id) ? 'boxer' : 'remera');
  let gapViejo = 0;
  let gapNuevo = 0;
  let consultas = 0;
  for (const consultaId of Object.values(grupos).flat()) {
    const propio = modeloDe(consultaId);
    let mejorPropioViejo = 0;
    let mejorAjenoViejo = 0;
    let mejorPropioNuevo = 0;
    let mejorAjenoNuevo = 0;
    for (const otroId of Object.values(grupos).flat()) {
      if (otroId === consultaId) continue;
      const viejo = similitudAnterior(cache.get(consultaId).viejo, cache.get(otroId).viejo, pesos);
      const nuevo = calcularSimilitud(cache.get(consultaId).nuevo, cache.get(otroId).nuevo, pesos);
      if (modeloDe(otroId) === propio) {
        mejorPropioViejo = Math.max(mejorPropioViejo, viejo.score);
        mejorPropioNuevo = Math.max(mejorPropioNuevo, nuevo.score);
      } else {
        mejorAjenoViejo = Math.max(mejorAjenoViejo, viejo.score);
        mejorAjenoNuevo = Math.max(mejorAjenoNuevo, nuevo.score);
      }
    }
    const nombre = propio === 'boxer' ? 'bóxer' : 'remera';
    console.log(
      `${nombre} ${consultaId.slice(0, 8)}  antes propio ${(mejorPropioViejo * 100).toFixed(1)} ajeno ${(mejorAjenoViejo * 100).toFixed(1)}  ` +
      `ahora propio ${(mejorPropioNuevo * 100).toFixed(1)} ajeno ${(mejorAjenoNuevo * 100).toFixed(1)}`
    );
    ok(mejorPropioNuevo > mejorAjenoNuevo, `${nombre} conserva el primer puesto`);
    ok(mejorPropioNuevo - mejorAjenoNuevo > mejorPropioViejo - mejorAjenoViejo, `${nombre} separa más que el motor 2.1.0`);
    ok(mejorAjenoNuevo < mejorAjenoViejo, `${nombre} baja la prenda distinta`);
    gapViejo += mejorPropioViejo - mejorAjenoViejo;
    gapNuevo += mejorPropioNuevo - mejorAjenoNuevo;
    consultas++;
  }
  console.log(`Separación media antes ${(gapViejo / consultas).toFixed(3)} ahora ${(gapNuevo / consultas).toFixed(3)}`);
}

if (fallos > 0) {
  console.error(`${fallos} comprobaciones fallaron`);
  process.exit(1);
}
console.log('calibración: todas las comprobaciones pasaron');
