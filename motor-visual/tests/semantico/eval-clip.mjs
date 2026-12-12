/**
 * Motor B: embeddings CLIP (Xenova/clip-vit-base-patch32, cuantizado).
 * Mismo protocolo que tests/eval-motor.mjs para comparar A/B/C.
 * Ejecutar: node eval-clip.mjs  (descarga el modelo la primera vez, ~90MB)
 */
import { pipeline, RawImage, env } from '@xenova/transformers';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

env.cacheDir = './modelos';
const BASE = join(dirname(fileURLToPath(import.meta.url)), '..', 'fotos');

const manifest = JSON.parse(readFileSync(join(BASE, 'manifest.json'), 'utf8'));
const GRUPOS_CAL = new Set(['sujetador-negro', 'remera-freeknowledge', 'poncho-sanmartin']);

console.log('\n═══ Motor B: embeddings CLIP ═══\n');
const t0 = Date.now();
const extractor = await pipeline('image-feature-extraction', 'Xenova/clip-vit-base-patch32', { quantized: true });
console.log(`Modelo cargado en ${((Date.now() - t0) / 1000).toFixed(1)}s`);

const items = [];
for (const e of manifest) {
  const buf = readFileSync(join(BASE, '..', e.raw));
  // RGBA -> RGB
  const rgb = new Uint8Array(e.width * e.height * 3);
  for (let i = 0, j = 0; i < buf.length; i += 4, j += 3) {
    rgb[j] = buf[i]; rgb[j + 1] = buf[i + 1]; rgb[j + 2] = buf[i + 2];
  }
  const img = new RawImage(rgb, e.width, e.height, 3);
  const t1 = Date.now();
  const out = await extractor(img, { pooling: 'mean', normalize: true });
  const raw = Array.from(out.data); const norma = Math.sqrt(raw.reduce((a, v) => a + v * v, 0)); const emb = raw.map((v) => v / (norma || 1));
  items.push({ ...e, emb, ms: Date.now() - t1 });
}
console.log(`Embeddings: ${items.length} fotos, ${items[0].emb.length} dims, ${(items.reduce((a, i) => a + i.ms, 0) / items.length).toFixed(0)} ms/foto\n`);

const cos = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += a[i] * b[i]; return d; };

const cal = items.filter((i) => GRUPOS_CAL.has(i.grupo));
const ev = items.filter((i) => !GRUPOS_CAL.has(i.grupo));

const mismos = [], distintos = [];
for (let i = 0; i < cal.length; i++)
  for (let j = i + 1; j < cal.length; j++) {
    const s = cos(cal[i].emb, cal[j].emb);
    (cal[i].grupo === cal[j].grupo ? mismos : distintos).push(s);
  }
console.log(`Calibración — mismo grupo: [${Math.min(...mismos).toFixed(3)} .. ${Math.max(...mismos).toFixed(3)}]`);
console.log(`Calibración — distinto grupo: [${Math.min(...distintos).toFixed(3)} .. ${Math.max(...distintos).toFixed(3)}]\n`);

const UMBRAL_FUERTE = 0.85, UMBRAL_DEBIL = 0.70;
let top1 = 0, top3 = 0, falsas = 0, rechazos = 0;
const conPar = ev.filter((i) => ev.filter((j) => j.grupo === i.grupo).length > 1).length;
const unicas = ev.filter((i) => ev.filter((j) => j.grupo === i.grupo).length === 1);

for (const q of ev) {
  const catalogo = items.filter((i) => i.nombre !== q.nombre);
  const rankeado = catalogo.map((c) => ({ grupo: c.grupo, nombre: c.nombre, score: cos(q.emb, c.emb) })).sort((a, b) => b.score - a.score);
  const mismo = rankeado.filter((r) => r.grupo === q.grupo);
  const pos = mismo.length ? rankeado.indexOf(mismo[0]) + 1 : null;
  const mejor = rankeado[0];
  const esUnico = ev.filter((i) => i.grupo === q.grupo).length === 1;
  if (!esUnico) {
    if (pos === 1) top1++;
    if (pos !== null && pos <= 3) top3++;
    console.log(`  ${q.nombre}: pos=${pos ?? '—'} mejor=${mejor.nombre} (${mejor.score.toFixed(3)})`);
  } else {
    if (mejor.score >= UMBRAL_FUERTE && mejor.grupo !== q.grupo) { falsas++; console.log(`  ${q.nombre}: FALSA → ${mejor.nombre} (${mejor.score.toFixed(3)})`); }
    else { rechazos++; console.log(`  ${q.nombre}: rechazo OK (mejor ${mejor.score.toFixed(3)}) [única]`); }
  }
}
console.log(`\nTop-1: ${top1}/${conPar} consultas   Top-3: ${top3}/${conPar} consultas`);
console.log(`Falsas: ${falsas}   Rechazos: ${rechazos}/${unicas.length}`);
