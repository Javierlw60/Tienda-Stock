/**
 * Pruebas de rendimiento — ejecutan el código TypeScript canónico de src/.
 *
 * Ejecutar: node --import ./tests/ts-loader.mjs tests/rendimiento.mjs
 *
 * QUÉ MIDE Y QUÉ NO:
 *  - Tiempo de extracción de características sobre imágenes sintéticas
 *    generadas al vuelo (NO son fotos reales).
 *  - Tiempo de búsqueda contra catálogos SIMULADOS de 100, 500, 1.000 y 5.000
 *    modelos, con descriptores sintéticos (vectores de rasgos).
 *  - NO mide descarga de fotos, ni red, ni base de datos: eso lo aporta la
 *    integración de Cursor. Los tiempos reales con fotos se miden en
 *    tests/eval-motor.mjs.
 */

import {
  extraerCaracteristicas,
  normalizarImagen,
  IndiceVisual,
  CONFIG_POR_DEFECTO,
  DIMS_LAYOUT,
  FORMATO_DESCRIPTOR,
  VERSION_EXTRACTOR,
} from '../src/index.ts';

console.log(`\n═══ Rendimiento del Motor Visual (código canónico TS) ═══`);
console.log(`Extractor: ${VERSION_EXTRACTOR} | formato descriptor: ${FORMATO_DESCRIPTOR}\n`);

// ─── 1. Tiempo de extracción (imágenes sintéticas) ────────────────

function crearImagen(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = (x * 37 + y * 17) & 0xff;
      data[i + 1] = (x * 11 + y * 53) & 0xff;
      data[i + 2] = (x * 7 + y * 29) & 0xff;
      data[i + 3] = 255;
    }
  }
  // Formato ImageData (entrada del pipeline), no ImagenNormalizada.
  return { data, width: w, height: h };
}

async function medir(fn, veces) {
  const tiempos = [];
  for (let i = 0; i < veces; i++) {
    const t0 = performance.now();
    await fn(i);
    tiempos.push(performance.now() - t0);
  }
  tiempos.sort((a, b) => a - b);
  return {
    promedio: tiempos.reduce((a, b) => a + b, 0) / tiempos.length,
    mediana: tiempos[Math.floor(tiempos.length / 2)],
    min: tiempos[0],
    max: tiempos[tiempos.length - 1],
  };
}

console.log('1. Extracción de características (imágenes sintéticas)');
console.log('   (pipeline completo: normalizarImagen + extraerCaracteristicas)');
for (const [w, h] of [[512, 512], [1024, 768], [2048, 1536]]) {
  const img = crearImagen(w, h);
  const t = await medir(async () => {
    const norm = await normalizarImagen(img, CONFIG_POR_DEFECTO.tamanoMaximo);
    if (!norm.ok) throw new Error(norm.error.detalle);
    const r = extraerCaracteristicas(norm.valor);
    if (!r.ok) throw new Error(r.error.detalle);
  }, 15);
  console.log(
    `  ${w}x${h}: promedio ${t.promedio.toFixed(1)} ms | mediana ${t.mediana.toFixed(1)} ms | min ${t.min.toFixed(1)} | max ${t.max.toFixed(1)}`
  );
}

// ─── 2. Búsqueda contra catálogos simulados ───────────────────────

function descriptorSintetico(seed) {
  // Vectores normalizados pseudoaleatorios deterministas por semilla.
  let s = seed * 2654435761 % 4294967296;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const vec = (n) => {
    const v = new Float32Array(n);
    let suma = 0;
    for (let i = 0; i < n; i++) { v[i] = rnd(); suma += v[i] * v[i]; }
    const norma = Math.sqrt(suma);
    for (let i = 0; i < n; i++) v[i] /= norma;
    return v;
  };
  return {
    version: VERSION_EXTRACTOR,
    formatoVersion: FORMATO_DESCRIPTOR,
    hash: BigInt(Math.floor(rnd() * Number.MAX_SAFE_INTEGER)),
    histogramaColor: { binsH: vec(12), binsS: vec(6), binsV: vec(6) },
    momentosColor: {
      mediaR: rnd(), mediaG: rnd(), mediaB: rnd(),
      desvioR: rnd() * 0.3, desvioG: rnd() * 0.3, desvioB: rnd() * 0.3,
    },
    histogramaGradientes: { bins: vec(8) },
    layout: { celdas: vec(DIMS_LAYOUT) },
    coloresDominantes: ['#112233', '#445566', '#778899'],
    descriptor: vec(74),
  };
}

console.log('\n2. Búsqueda contra catálogos simulados (descriptores sintéticos)');
console.log('   (fuerza bruta, sin índice aproximado; navegador/Node puro)\n');
console.log('   modelos | búsqueda prom | búsqueda mediana | extracción+busqueda total');
for (const n of [100, 500, 1000, 5000]) {
  const indice = new IndiceVisual();
  for (let i = 0; i < n; i++) {
    indice.agregar({ id: `m-${i}`, modeloId: `m-${i}`, caracteristicas: descriptorSintetico(i + 1) });
  }
  const consulta = descriptorSintetico(999999);
  const t = await medir(() => {
    const res = indice.buscarConCaracteristicas(consulta);
    if (res.candidatos.length === 0) throw new Error('catálogo vacío');
  }, 25);
  console.log(
    `   ${String(n).padStart(6)} | ${t.promedio.toFixed(2).padStart(10)} ms | ${t.mediana.toFixed(2).padStart(13)} ms | ${t.max.toFixed(2).padStart(10)} ms (peor)`
  );
}

console.log('\nObservaciones:');
console.log('- Imágenes y descriptores SINTÉTICOS. Los tiempos con fotos reales se');
console.log('  miden en tests/eval-motor.mjs.');
console.log('- El catálogo se carga con descriptores precalculados: en producción la');
console.log('  búsqueda NO descarga ni procesa fotografías (ver MOTOR-VISUAL-INTEGRACION.md).');
console.log('- Sin WebGPU ni dependencias pesadas: todo corre en CPU/JS puro.\n');
