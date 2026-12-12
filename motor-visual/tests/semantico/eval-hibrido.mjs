/** Motor D híbrido: CLIP (semántico) + motor clásico A. Mismo protocolo. */
import { pipeline, RawImage, env } from '@xenova/transformers';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
env.cacheDir = './modelos';
const T = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(T, 'fotos/manifest.json'), 'utf8'));
const GRUPOS_CAL = new Set(['sujetador-negro', 'remera-freeknowledge', 'poncho-sanmartin']);

// Clásico (A) compacto
function aGris(d, w, h) { const s = new Float32Array(w * h); for (let i = 0, j = 0; i < d.length; i += 4, j++) s[j] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; return s; }
function pHash(d, w, h) {
  const N = 32, g = aGris(d, w, h), b = new Float32Array(N * N), rx = w / N, ry = h / N;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) b[y * N + x] = g[Math.min(h - 1, Math.floor(y * ry)) * w + Math.min(w - 1, Math.floor(x * rx))];
  const c = new Float32Array(N * N);
  for (let u = 0; u < N; u++) for (let t = 0; t < N; t++) c[u * N + t] = Math.cos(((2 * t + 1) * u * Math.PI) / (2 * N));
  const m = new Float32Array(N * N), o = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let u = 0; u < N; u++) { let s = 0; for (let t = 0; t < N; t++) s += b[y * N + t] * c[u * N + t]; m[y * N + u] = s; }
  for (let x = 0; x < N; x++) for (let v = 0; v < N; v++) { let s = 0; for (let t = 0; t < N; t++) s += m[t * N + x] * c[v * N + t]; o[v * N + x] = s; }
  const cf = []; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { if (!x && !y) continue; cf.push(o[y * N + x]); }
  const so = [...cf].sort((a, b2) => a - b2), md = so[Math.floor(so.length / 2)];
  let hh = 0n; for (const v of cf) { hh <<= 1n; if (v > md) hh |= 1n; } return hh;
}
function hamming(a, b) { let x = a ^ b, c = 0; while (x) { c += Number(x & 1n); x >>= 1n; } return c; }
function hsv(d) {
  const H = new Float32Array(12), S = new Float32Array(6), V = new Float32Array(6), n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), df = mx - mn;
    let hh = 0; if (df > 0) { if (mx === r) hh = ((g - b) / df) % 6; else if (mx === g) hh = (b - r) / df + 2; else hh = (r - g) / df + 4; hh /= 6; if (hh < 0) hh += 1; }
    H[Math.min(11, Math.floor(hh * 12))]++; S[Math.min(5, Math.floor((mx === 0 ? 0 : df / mx) * 6))]++; V[Math.min(5, Math.floor(mx * 6))]++;
  }
  for (let i = 0; i < 12; i++) H[i] /= n; for (let i = 0; i < 6; i++) { S[i] /= n; V[i] /= n; }
  return { H, S, V };
}
function lay(d, w, h) {
  const G = 3, cw = Math.floor(w / G), ch = Math.floor(h / G), v = [];
  for (let cy = 0; cy < G; cy++) for (let cx = 0; cx < G; cx++) {
    let sr = 0, sg = 0, sb = 0, n = 0;
    for (let y = cy * ch; y < (cy + 1) * ch; y++) for (let x = cx * cw; x < (cx + 1) * cw; x++) { const i = (y * w + x) * 4; sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; n++; }
    v.push(sr / n / 255, sg / n / 255, sb / n / 255);
  }
  const vec = new Float32Array(v), nm = Math.sqrt(vec.reduce((a, x) => a + x * x, 0));
  if (nm > 0) for (let i = 0; i < vec.length; i++) vec[i] /= nm;
  return vec;
}
function scoreClasico(a, b) {
  const sH = 1 - hamming(a.hash, b.hash) / 64;
  const it = (x, y) => { let s = 0; for (let i = 0; i < x.length; i++) s += Math.min(x[i], y[i]); return s; };
  const sC = (it(a.hsv.H, b.hsv.H) + it(a.hsv.S, b.hsv.S) + it(a.hsv.V, b.hsv.V)) / 3;
  let dp = 0, na = 0, nb = 0; for (let i = 0; i < a.lay.length; i++) { dp += a.lay[i] * b.lay[i]; na += a.lay[i] * a.lay[i]; nb += b.lay[i] * b.lay[i]; }
  const sL = na && nb ? dp / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
  return 0.20 * sH + 0.45 * sC + 0.35 * sL;
}

const extractor = await pipeline('image-feature-extraction', 'Xenova/clip-vit-base-patch32', { quantized: true });
const items = [];
for (const e of manifest) {
  const buf = readFileSync(join(T, e.raw));
  const d = new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.byteLength);
  const rgb = new Uint8Array(e.width * e.height * 3);
  for (let i = 0, j = 0; i < buf.length; i += 4, j += 3) { rgb[j] = buf[i]; rgb[j + 1] = buf[i + 1]; rgb[j + 2] = buf[i + 2]; }
  const out = await extractor(new RawImage(rgb, e.width, e.height, 3), { pooling: 'mean', normalize: true });
  const raw = Array.from(out.data); const nm = Math.sqrt(raw.reduce((a, v) => a + v * v, 0));
  items.push({ ...e, clip: raw.map((v) => v / (nm || 1)), cla: { hash: pHash(d, e.width, e.height), hsv: hsv(d), lay: lay(d, e.width, e.height) } });
}

const cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const scoreD = (a, b) => 0.55 * cos(a.clip, b.clip) + 0.45 * scoreClasico(a.cla, b.cla);

const cal = items.filter((i) => GRUPOS_CAL.has(i.grupo));
const ev = items.filter((i) => !GRUPOS_CAL.has(i.grupo));
const mis = [], dis = [];
for (let i = 0; i < cal.length; i++) for (let j = i + 1; j < cal.length; j++) { const s = scoreD(cal[i], cal[j]); (cal[i].grupo === cal[j].grupo ? mis : dis).push(s); }
console.log('\n═══ Motor D híbrido (CLIP 55% + clásico 45%) ═══\n');
console.log(`Calibración mismo grupo: [${Math.min(...mis).toFixed(3)} .. ${Math.max(...mis).toFixed(3)}]`);
console.log(`Calibración distinto:    [${Math.min(...dis).toFixed(3)} .. ${Math.max(...dis).toFixed(3)}]\n`);
const UF = 0.80;
let top1 = 0, top3 = 0, falsas = 0, rech = 0;
const conPar = ev.filter((i) => ev.filter((j) => j.grupo === i.grupo).length > 1).length;
const uni = ev.filter((i) => ev.filter((j) => j.grupo === i.grupo).length === 1);
for (const q of ev) {
  const cat = items.filter((i) => i.nombre !== q.nombre);
  const rk = cat.map((c) => ({ grupo: c.grupo, nombre: c.nombre, s: scoreD(q, c) })).sort((a, b) => b.s - a.s);
  const mg = rk.filter((r) => r.grupo === q.grupo);
  const pos = mg.length ? rk.indexOf(mg[0]) + 1 : null;
  const mejor = rk[0];
  const esU = ev.filter((i) => i.grupo === q.grupo).length === 1;
  if (!esU) { if (pos === 1) top1++; if (pos !== null && pos <= 3) top3++; console.log(`  ${q.nombre}: pos=${pos ?? '—'} mejor=${mejor.nombre} (${mejor.s.toFixed(3)})`); }
  else { if (mejor.s >= UF && mejor.grupo !== q.grupo) { falsas++; console.log(`  ${q.nombre}: FALSA → ${mejor.nombre} (${mejor.s.toFixed(3)})`); } else { rech++; console.log(`  ${q.nombre}: rechazo OK (${mejor.s.toFixed(3)}) [única]`); } }
}
console.log(`\nTop-1: ${top1}/${conPar}   Top-3: ${top3}/${conPar}   Falsas: ${falsas}   Rechazos: ${rech}/${uni.length}`);
