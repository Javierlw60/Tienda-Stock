/**
 * Evaluación del motor visual con fotos REALES — ejecuta el código TypeScript
 * canónico de src/ (sin copias de la lógica).
 *
 * Ejecutar: node --import ./tests/ts-loader.mjs tests/eval-motor.mjs
 * Requiere las fotos preparadas:  python3 tests/preparar_fotos.py
 * (el dataset se descarga con tests/fotos/descargar.sh; procedencia y
 * licencias en tests/fotos/PRESENCIA.md)
 *
 * PROTOCOLO (declarado de antemano):
 *  - CALIBRACIÓN (mirar, no medir): sujetador, remera, poncho → reparto de
 *    scores mismo-grupo vs distinto-grupo. Sirve para entender umbrales.
 *  - EVALUACIÓN (medir): jeans, refajo, campera (+ opcionales si se
 *    descargaron). No se usan para tocar nada.
 *  - Consulta = una foto; catálogo = todas las demás (leave-one-out).
 *  - Top-1/Top-3: la otra foto del mismo grupo debe estar en esa posición.
 *  - Falsa coincidencia fuerte: prenda única sugerida como coincidencia_fuerte
 *    contra un grupo distinto.
 *  - Rechazo: prenda única SIN pareja real. Se separa en dos categorías:
 *      · prenda_nueva   (score < umbral débil)
 *      · revisar_candidatos (score intermedio: revisión manual, NO es rechazo
 *        automático correcto ni coincidencia fuerte).
 *  - Ambigüedad: consulta donde el margen entre 1° y 2° es menor que la
 *    ventana mínima.
 *
 * LIMITACIONES (se declaran, no se esconden):
 *  - Pocas fotos independientes (2 pares de misma prenda física en el conjunto
 *    base). Las métricas son INDICATIVAS, no de producción.
 *  - Las fotos no son capturas propias hechas para esta evaluación.
 */

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = join(dirname(fileURLToPath(import.meta.url)));
const MANIFEST = join(BASE, 'fotos', 'manifest.json');

import {
  IndiceVisual,
  extraerCaracteristicas,
  CONFIG_POR_DEFECTO,
  VERSION_EXTRACTOR,
} from '../src/index.ts';

if (!existsSync(MANIFEST)) {
  console.log('\n⚠️  No hay fotos reales preparadas (falta tests/fotos/manifest.json).');
  console.log('   Descargá con:  bash tests/fotos/descargar.sh && python3 tests/preparar_fotos.py');
  console.log('   LIMITACIÓN: la evaluación con fotos reales NO se ejecutó en este entorno.\n');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8'));
if (!Array.isArray(manifest) || manifest.length === 0) {
  console.log('\n⚠️  manifest.json vacío: sin fotos reales. Evaluación no ejecutada.\n');
  process.exit(1);
}

const GRUPOS_CAL = new Set(['sujetador-negro', 'remera-freeknowledge', 'poncho-sanmartin']);
const { umbralFuerte, umbralDebil, margenMinimo } = CONFIG_POR_DEFECTO;

console.log(`\n═══ Evaluación con fotos REALES (código canónico ${VERSION_EXTRACTOR}) ═══`);
console.log(`Umbrales provisionales: fuerte=${umbralFuerte} débil=${umbralDebil} ventana=${margenMinimo}\n`);

// ─── Carga + extracción (se mide el tiempo) ───────────────────────

const items = [];
for (const e of manifest) {
  const ruta = join(BASE, e.raw);
  if (!existsSync(ruta)) {
    console.log(`  ⚠️ falta ${e.raw} (regenerar con tests/preparar_fotos.py)`);
    continue;
  }
  const buf = readFileSync(ruta);
  const img = {
    pixels: new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.byteLength),
    width: e.width,
    height: e.height,
  };
  const t0 = performance.now();
  const car = extraerCaracteristicas(img);
  const ms = performance.now() - t0;
  if (!car.ok) {
    console.log(`  ⚠️ ${e.nombre}: extracción falló (${car.error.codigo})`);
    continue;
  }
  items.push({ ...e, caracteristicas: car.valor, extraccionMs: ms });
}

if (items.length < 2) {
  console.log('\n⚠️  Menos de 2 fotos utilizables: no hay evaluación posible.\n');
  process.exit(1);
}

const tiempos = items.map((i) => i.extraccionMs).sort((a, b) => a - b);
const extracProm = tiempos.reduce((a, b) => a + b, 0) / tiempos.length;
console.log(`Fotos evaluadas: ${items.length}`);
console.log(`Extracción: promedio ${extracProm.toFixed(1)} ms | mediana ${tiempos[Math.floor(tiempos.length / 2)].toFixed(1)} ms\n`);

// ─── Calibración (solo mirar) ──────────────────────────────────────

const cal = items.filter((i) => GRUPOS_CAL.has(i.grupo));
const ev = items.filter((i) => !GRUPOS_CAL.has(i.grupo));

if (cal.length >= 2) {
  const mismos = [], distintos = [];
  for (let i = 0; i < cal.length; i++) {
    for (let j = i + 1; j < cal.length; j++) {
      const idx = new IndiceVisual();
      idx.agregar({ id: 'b', caracteristicas: cal[j].caracteristicas });
      const r = idx.buscarConCaracteristicas(cal[i].caracteristicas);
      const score = r.candidatos[0].similitud.score;
      (cal[i].grupo === cal[j].grupo ? mismos : distintos).push(score);
    }
  }
  console.log('CALIBRACIÓN (conjunto de calibración, NO son métricas):');
  if (mismos.length) console.log(`  mismo grupo: ${mismos.map((s) => s.toFixed(3)).join(', ')}`);
  if (distintos.length) {
    console.log(
      `  distinto grupo: min ${Math.min(...distintos).toFixed(3)} .. max ${Math.max(...distintos).toFixed(3)} (n=${distintos.length})`
    );
  }
  console.log('');
} else {
  console.log('CALIBRACIÓN: sin pares suficientes en el conjunto de calibración.\n');
}

// ─── Evaluación (medir) ───────────────────────────────────────────

let top1 = 0, top3 = 0, consultasConPar = 0, unicas = 0;
let falsasFuertes = 0, rechazoNueva = 0, rechazoRevision = 0, ambiguas = 0;
let busquedaMsTotal = 0, consultas = 0;
const detalles = [];

for (const q of ev) {
  consultas++;
  const indice = new IndiceVisual();
  for (const c of items) {
    if (c.nombre === q.nombre) continue;
    indice.agregar({
      id: c.nombre,
      modeloId: c.grupo,
      metadata: { nombreGenerico: c.grupo },
      caracteristicas: c.caracteristicas,
    });
  }
  const t0 = performance.now();
  const res = indice.buscarConCaracteristicas(q.caracteristicas);
  busquedaMsTotal += performance.now() - t0;

  const mismoGrupo = res.candidatos.filter((c) => c.referencia.modeloId === q.grupo);
  const esUnica = ev.filter((i) => i.grupo === q.grupo).length === 1;
  const margen = res.candidatos.length > 1
    ? res.candidatos[0].similitud.score - res.candidatos[1].similitud.score
    : Infinity;
  if (margen < margenMinimo) ambiguas++;

  if (!esUnica) {
    consultasConPar++;
    const pos = mismoGrupo.length > 0
      ? res.candidatos.indexOf(mismoGrupo[0]) + 1
      : null;
    if (pos === 1) top1++;
    if (pos !== null && pos <= 3) top3++;
    detalles.push(`  ${q.nombre} (${q.grupo}): posición del par real = ${pos ?? 'fuera del top'} | mejor=${res.candidatos[0]?.referencia.modeloId} (${res.candidatos[0]?.similitud.score.toFixed(3)}) | ${res.sugerencia}`);
  } else {
    unicas++;
    const mejor = res.candidatos[0];
    const coincideGrupoReal = mejor?.referencia.modeloId === q.grupo;
    if (res.sugerencia === 'coincidencia_fuerte' && !coincideGrupoReal) {
      falsasFuertes++;
    } else if (res.sugerencia === 'prenda_nueva') {
      rechazoNueva++;
    } else {
      rechazoRevision++;
    }
    detalles.push(`  ${q.nombre} (${q.grupo}) [sin pareja real]: mejor=${mejor?.referencia.modeloId ?? '—'} (${mejor?.similitud.score.toFixed(3) ?? '—'}) | ${res.sugerencia}`);
  }
}

console.log('EVALUACIÓN (conjunto de evaluación):');
console.log(`  Consultas: ${consultas} (con pareja real: ${consultasConPar}, prendas únicas: ${unicas})`);
if (consultasConPar > 0) {
  console.log(`  Top-1: ${top1}/${consultasConPar}   Top-3: ${top3}/${consultasConPar}`);
} else {
  console.log('  Top-1/Top-3: sin consultas con pareja real en este conjunto.');
}
console.log(`  Falsas coincidencias fuertes (prenda única → grupo equivocado): ${falsasFuertes}`);
console.log(`  Rechazos de prenda única: ${rechazoNueva} como 'prenda_nueva' + ${rechazoRevision} como 'revisar_candidatos'`);
console.log(`  (IMPORTANTE: 'revisar_candidatos' NO es rechazo correcto: es revisión manual)`);
console.log(`  Consultas ambiguas (ventana < ${margenMinimo}): ${ambiguas}`);
console.log(`  Búsqueda: promedio ${(busquedaMsTotal / Math.max(1, consultas)).toFixed(2)} ms/consulta (catálogo de ${items.length - 1})`);
for (const d of detalles) console.log(d);
console.log('');

// ─── Conclusiones honestas ─────────────────────────────────────────

const paresReales = new Set(ev.filter((i) => ev.filter((j) => j.grupo === i.grupo).length > 1).map((i) => i.grupo));
console.log('LIMITACIONES:');
console.log(`- Fotos independientes disponibles: ${items.length} (${paresReales.size} pares de misma prenda en evaluación).`);
console.log('- Conjunto pequeño: las tasas Top-1/Top-3 son INDICATIVAS, no definitivas.');
console.log('- Fotos de Wikimedia Commons (tests/fotos/PRESENCIA.md), no capturas propias.');
console.log('- No se fijan pesos/umbrales definitivos con esta evidencia.\n');
