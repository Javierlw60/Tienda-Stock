/**
 * Harness de evaluación del motor visual con fotos reales.
 * Ejecutar: node tests/eval-motor.mjs
 *
 * Protocolo (documentado en EVALUACION-MOTOR-VISUAL.md):
 *  - Conjunto de CALIBRACIÓN: sujetador (par), remera, poncho → fija umbrales.
 *  - Conjunto de EVALUACIÓN: jeans (par), refajo, campera (+ opcionales) → mide.
 *  - Consulta = una foto; catálogo = todas las demás.
 *  - Top-1/Top-3: la otra foto del mismo grupo debe estar en esa posición.
 *  - Falsa coincidencia: prenda única sugerida con confianza fuerte a otro grupo.
 *  - Rechazo correcto: prenda única que termina en "prenda_nueva" o "revisar".
 */

import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = join(dirname(fileURLToPath(import.meta.url)));

// ─── Motor A: réplica exacta de src/features.ts + src/similarity.ts ─
// (mismo algoritmo que el motor publicado; sin dependencias para Node)

function cargarRaw(e) {
  const buf = readFileSync(join(BASE, e.raw));
  return {
    data: new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.byteLength),
    width: e.width, height: e.height,
  };
}

function aGris(img) {
  const s = new Float32Array(img.width * img.height);
  for (let i = 0, j = 0; i < img.data.length; i += 4, j++)
    s[j] = 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
  return s;
}

function pHash(img) {
  const N = 32, gris = aGris(img), bloque = new Float32Array(N * N);
  const rx = img.width / N, ry = img.height / N;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      bloque[y * N + x] = gris[Math.min(img.height - 1, Math.floor(y * ry)) * img.width + Math.min(img.width - 1, Math.floor(x * rx))];
  const cosT = new Float32Array(N * N);
  for (let u = 0; u < N; u++)
    for (let t = 0; t < N; t++) cosT[u * N + t] = Math.cos(((2 * t + 1) * u * Math.PI) / (2 * N));
  const tmp = new Float32Array(N * N), out = new Float32Array(N * N);
  for (let y = 0; y < N; y++)
    for (let u = 0; u < N; u++) { let s = 0; for (let t = 0; t < N; t++) s += bloque[y * N + t] * cosT[u * N + t]; tmp[y * N + u] = s; }
  for (let x = 0; x < N; x++)
    for (let v = 0; v < N; v++) { let s = 0; for (let t = 0; t < N; t++) s += tmp[t * N + x] * cosT[v * N + t]; out[v * N + x] = s; }
  const coefs = [];
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) { if (x === 0 && y === 0) continue; coefs.push(out[y * N + x]); }
  const sorted = [...coefs].sort((a, b) => a - b);
  const med = sorted[Math.floor(sorted.length / 2)];
  let h = 0n;
  for (const c of coefs) { h <<= 1n; if (c > med) h |= 1n; }
  return h;
}

function hamming(a, b) { let x = a ^ b, c = 0; while (x) { c += Number(x & 1n); x >>= 1n; } return c; }

function histHSV(img) {
  const binsH = new Float32Array(12), binsS = new Float32Array(6), binsV = new Float32Array(6);
  const total = img.data.length / 4;
  for (let i = 0; i < img.data.length; i += 4) {
    const r = img.data[i] / 255, g = img.data[i + 1] / 255, b = img.data[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d > 0) { if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h /= 6; if (h < 0) h += 1; }
    const s = max === 0 ? 0 : d / max, v = max;
    binsH[Math.min(11, Math.floor(h * 12))]++;
    binsS[Math.min(5, Math.floor(s * 6))]++;
    binsV[Math.min(5, Math.floor(v * 6))]++;
  }
  for (let i = 0; i < 12; i++) binsH[i] /= total;
  for (let i = 0; i < 6; i++) { binsS[i] /= total; binsV[i] /= total; }
  return { binsH, binsS, binsV };
}

function momentos(img) {
  const n = img.data.length / 4;
  let sr = 0, sg = 0, sb = 0;
  for (let i = 0; i < img.data.length; i += 4) { sr += img.data[i]; sg += img.data[i + 1]; sb += img.data[i + 2]; }
  const mR = sr / n, mG = sg / n, mB = sb / n;
  let vR = 0, vG = 0, vB = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    vR += (img.data[i] - mR) ** 2; vG += (img.data[i + 1] - mG) ** 2; vB += (img.data[i + 2] - mB) ** 2;
  }
  return { mediaR: mR / 255, mediaG: mG / 255, mediaB: mB / 255, desvioR: Math.sqrt(vR / n) / 255, desvioG: Math.sqrt(vG / n) / 255, desvioB: Math.sqrt(vB / n) / 255 };
}

function gradientes(img) {
  const gris = aGris(img), w = img.width, h = img.height, bins = new Float32Array(8);
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = gris[i + 1] - gris[i - 1], gy = gris[i + w] - gris[i - w];
      const mag = Math.sqrt(gx * gx + gy * gy);
      if (mag < 8) continue;
      let ang = Math.atan2(gy, gx); if (ang < 0) ang += Math.PI;
      bins[Math.min(7, Math.floor((ang / Math.PI) * 8))] += mag;
    }
  const suma = bins.reduce((a, b) => a + b, 0);
  if (suma > 0) for (let i = 0; i < 8; i++) bins[i] /= suma;
  return bins;
}

function extraer(img) {
  return { hash: pHash(img), hsv: histHSV(img), mom: momentos(img), grad: gradientes(img) };
}

function scoreMotorA(a, b) {
  const sHash = 1 - hamming(a.hash, b.hash) / 64;
  const inter = (x, y) => { let s = 0; for (let i = 0; i < x.length; i++) s += Math.min(x[i], y[i]); return s; };
  const sColor = (inter(a.hsv.binsH, b.hsv.binsH) + inter(a.hsv.binsS, b.hsv.binsS) + inter(a.hsv.binsV, b.hsv.binsV)) / 3;
  let dot = 0, nx = 0, ny = 0;
  for (let i = 0; i < 8; i++) { dot += a.grad[i] * b.grad[i]; nx += a.grad[i] * a.grad[i]; ny += b.grad[i] * b.grad[i]; }
  const sGrad = (nx === 0 || ny === 0) ? 0 : dot / (Math.sqrt(nx) * Math.sqrt(ny));
  const ma = a.mom, mb = b.mom;
  const d = Math.sqrt((ma.mediaR - mb.mediaR) ** 2 + (ma.mediaG - mb.mediaG) ** 2 + (ma.mediaB - mb.mediaB) ** 2 + (ma.desvioR - mb.desvioR) ** 2 + (ma.desvioG - mb.desvioG) ** 2 + (ma.desvioB - mb.desvioB) ** 2);
  const sMom = Math.max(0, 1 - d / Math.sqrt(6));
  return 0.15 * sHash + 0.40 * sColor + 0.25 * sGrad + 0.20 * sMom;
}

// ─── Motor C (híbrido mejorado): A + descriptor de layout 3×3 ─────
// Cada celda: media HSV + magnitud de gradiente → estructura espacial.

function layout(img) {
  const G = 3, celdas = [];
  const cw = Math.floor(img.width / G), ch = Math.floor(img.height / G);
  for (let cy = 0; cy < G; cy++)
    for (let cx = 0; cx < G; cx++) {
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (let y = cy * ch; y < (cy + 1) * ch; y++)
        for (let x = cx * cw; x < (cx + 1) * cw; x++) {
          const i = (y * img.width + x) * 4;
          sr += img.data[i]; sg += img.data[i + 1]; sb += img.data[i + 2]; n++;
        }
      celdas.push(sr / n / 255, sg / n / 255, sb / n / 255);
    }
  const vec = new Float32Array(celdas);
  const norma = Math.sqrt(vec.reduce((a, v) => a + v * v, 0));
  if (norma > 0) for (let i = 0; i < vec.length; i++) vec[i] /= norma;
  return vec;
}

function scoreLayout(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += a[i] * b[i];
  return Math.max(0, Math.min(1, dot));
}

function scoreMotorC(a, b) {
  return 0.70 * scoreMotorA(a, b) + 0.30 * scoreLayout(a.lay, b.lay);
}

// ─── Evaluación ────────────────────────────────────────────────────

const manifest = JSON.parse(readFileSync(join(BASE, 'fotos/manifest.json'), 'utf8'));
const GRUPOS_CAL = new Set(['sujetador-negro', 'remera-freeknowledge', 'poncho-sanmartin']);
const UMBRAL_FUERTE = 0.82, UMBRAL_DEBIL = 0.55;

console.log('\n═══ Evaluación del Motor Visual con fotos reales ═══\n');

const items = manifest.map((e) => {
  const img = cargarRaw(e);
  const t0 = performance.now();
  const car = extraer(img);
  const lay = layout(img);
  const ms = performance.now() - t0;
  return { ...e, car: { ...car, lay }, ms };
});

const tiempoMedio = items.reduce((a, i) => a + i.ms, 0) / items.length;
console.log(`Fotos cargadas: ${items.length}`);
console.log(`Tiempo de extracción promedio: ${tiempoMedio.toFixed(1)} ms/foto\n`);

function evalMotor(nombre, fnScore) {
  const cal = items.filter((i) => GRUPOS_CAL.has(i.grupo));
  const ev = items.filter((i) => !GRUPOS_CAL.has(i.grupo));

  // Calibración: distribución de scores mismo grupo vs distinto grupo
  const mismos = [], distintos = [];
  for (let i = 0; i < cal.length; i++)
    for (let j = i + 1; j < cal.length; j++) {
      const s = fnScore(cal[i].car, cal[j].car);
      (cal[i].grupo === cal[j].grupo ? mismos : distintos).push(s);
    }

  // Evaluación: leave-one-out sobre conjunto de evaluación
  let top1 = 0, top3 = 0, falsas = 0, rechazos = 0, consultas = 0;
  const detalles = [];
  for (const q of ev) {
    consultas++;
    const catalogo = items.filter((i) => i.nombre !== q.nombre);
    const rankeado = catalogo
      .map((c) => ({ grupo: c.grupo, nombre: c.nombre, score: fnScore(q.car, c.car) }))
      .sort((a, b) => b.score - a.score);
    const mismoGrupo = rankeado.filter((r) => r.grupo === q.grupo);
    const pos = mismoGrupo.length > 0 ? rankeado.indexOf(mismoGrupo[0]) + 1 : null;
    const mejor = rankeado[0];

    const esUnico = ev.filter((i) => i.grupo === q.grupo).length === 1;
    if (!esUnico) {
      if (pos === 1) top1++;
      if (pos !== null && pos <= 3) top3++;
    } else {
      if (mejor.score >= UMBRAL_FUERTE && mejor.grupo !== q.grupo) falsas++;
      else rechazos++;
    }
    detalles.push({ q: q.nombre, grupo: q.grupo, pos, mejor: mejor.nombre + ' (' + mejor.score.toFixed(3) + ')', esUnico });
  }

  const consultasPares = ev.filter((i) => ev.filter((j) => j.grupo === i.grupo).length > 1).length;
  const paresUnicos = new Set(ev.filter((i) => ev.filter((j) => j.grupo === i.grupo).length > 1).map((i) => i.grupo)).size;
  console.log(`── ${nombre} ──`);
  if (mismos.length) console.log(`  Calibración — mismo grupo: ${mismos.map((s) => s.toFixed(3)).join(', ')}`);
  if (distintos.length) console.log(`  Calibración — distinto grupo: [${Math.min(...distintos).toFixed(3)} .. ${Math.max(...distintos).toFixed(3)}]`);
  console.log(`  Evaluación (${consultas} consultas, ${paresUnicos} pares de misma prenda, ${consultasPares} consultas con par):`);
  console.log(`  Top-1: ${top1}/${consultasPares} consultas   Top-3: ${top3}/${consultasPares} consultas`);
  console.log(`  Falsas coincidencias: ${falsas}   Rechazos correctos: ${rechazos}/${ev.filter((i) => ev.filter((j) => j.grupo === i.grupo).length === 1).length}`);
  for (const d of detalles) console.log(`    ${d.q}: pos=${d.pos ?? '—'} mejor=${d.mejor}${d.esUnico ? ' [única]' : ''}`);
  console.log('');
  return { top1, top3, falsas, rechazos, pares: consultasPares, mismos, distintos };
}

const rA = evalMotor('Motor A (pHash + HSV + gradientes + momentos)', scoreMotorA);
const rC = evalMotor('Motor C híbrido (A + layout 3×3)', scoreMotorC);

console.log('Observaciones:');
console.log('- Dataset pequeño (8 fotos, 2 pares de misma prenda). Métricas indicativas, no definitivas.');
console.log('- Split: calibración = sujetador/remera/poncho; evaluación = jeans/refajo/campera.');
console.log('- Las fotos son de Wikimedia Commons (ver tests/fotos/PRESENCIA.md).');
console.log('- NO se inventan métricas: con más pares reales harían falta para calibrar producción.\n');
