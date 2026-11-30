/**
 * Pruebas del Motor Visual — ejecutables con Node.js (sin dependencias).
 * Genera imágenes sintéticas y verifica coincidencias, rechazos y consistencia.
 */

// ─── Generación de imágenes sintéticas ─────────────────────────────

function crearImagen(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fn(x, y);
      const i = (y * w + x) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  return { data, width: w, height: h };
}

function remera(colorBase, fondo, opciones) {
  const { ruido = 12, brillo = 1, desplazamiento = 0 } = opciones || {};
  return crearImagen(256, 256, (x, y) => {
    // La prenda ocupa ~80% del encuadre (como foto real de producto)
    const enPrenda = x > 16 + desplazamiento && x < 240 + desplazamiento && y > 16 && y < 240;
    if (!enPrenda) return fondo;
    const n = (Math.sin(x * 0.15) + Math.cos(y * 0.12)) * ruido * 0.5;
    return [
      Math.min(255, Math.max(0, Math.round(colorBase[0] * brillo + n))),
      Math.min(255, Math.max(0, Math.round(colorBase[1] * brillo + n))),
      Math.min(255, Math.max(0, Math.round(colorBase[2] * brillo + n))),
    ];
  });
}

// ─── Motor (versión autónoma para tests) ───────────────────────────

function aGris(img) {
  const s = new Float32Array(img.width * img.height);
  for (let i = 0, j = 0; i < img.data.length; i += 4, j++)
    s[j] = 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
  return s;
}

function phash(img) {
  const N = 32;
  const gris = aGris(img);
  const bloque = new Float32Array(N * N);
  const rx = img.width / N, ry = img.height / N;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++)
      bloque[y * N + x] = gris[
        Math.min(img.height - 1, Math.floor(y * ry)) * img.width + Math.min(img.width - 1, Math.floor(x * rx))
      ];
  const cosT = new Float32Array(N * N);
  for (let u = 0; u < N; u++)
    for (let t = 0; t < N; t++)
      cosT[u * N + t] = Math.cos(((2 * t + 1) * u * Math.PI) / (2 * N));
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

function histColor(img) {
  const bins = new Float32Array(24);
  const total = img.data.length / 4;
  for (let i = 0; i < img.data.length; i += 4) {
    const r = img.data[i] / 255, g = img.data[i + 1] / 255, b = img.data[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    let h = 0;
    if (d > 0) { if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h /= 6; if (h < 0) h += 1; }
    const s = max === 0 ? 0 : d / max, v = max;
    bins[Math.min(11, Math.floor(h * 12))]++;
    bins[12 + Math.min(5, Math.floor(s * 6))]++;
    bins[18 + Math.min(5, Math.floor(v * 6))]++;
  }
  for (let i = 0; i < 24; i++) bins[i] /= total;
  return bins;
}

function scoreCombinado(a, b) {
  const sHash = 1 - hamming(phash(a), phash(b)) / 64;
  const ha = histColor(a), hb = histColor(b);
  let inter = 0;
  for (let i = 0; i < 24; i++) inter += Math.min(ha[i], hb[i]);
  const sColor = inter / 3;
  return 0.35 * sHash + 0.65 * sColor;
}

// ─── Casos de prueba ───────────────────────────────────────────────

const ROJO = [200, 50, 50], AZUL = [50, 80, 200], BLANCO = [230, 230, 230], NEGRO = [30, 30, 30];

let pasaron = 0, fallaron = 0;

function verificar(nombre, condicion, detalle) {
  if (condicion) { console.log(`  ✅ ${nombre} — ${detalle}`); pasaron++; }
  else { console.log(`  ❌ ${nombre} — ${detalle}`); fallaron++; }
}

console.log('\n═══ Pruebas del Motor Visual ═══\n');

// 1. Misma prenda, misma foto
console.log('1. Misma prenda, misma foto');
const ref1 = remera(ROJO, BLANCO);
const ref1copy = remera(ROJO, BLANCO);
const s1 = scoreCombinado(ref1, ref1copy);
verificar('coincidencia alta', s1 > 0.90, `score=${s1.toFixed(3)} (>0.90)`);

// 2. Misma prenda, distinta iluminación
console.log('2. Misma prenda, distinta iluminación');
const ref2 = remera(ROJO, BLANCO, { brillo: 1.3 });
const s2 = scoreCombinado(ref1, ref2);
verificar('coincidencia alta', s2 > 0.70, `score=${s2.toFixed(3)} (>0.70)`);

// 3. Misma prenda, fondo distinto
console.log('3. Misma prenda, fondo distinto');
const ref3 = remera(ROJO, NEGRO);
const s3 = scoreCombinado(ref1, ref3);
verificar('coincidencia moderada', s3 > 0.50, `score=${s3.toFixed(3)} (>0.50)`);

// 4. Prenda similar pero diferente
console.log('4. Prenda de color similar pero diferente forma');
const ref4 = remera([210, 60, 60], BLANCO, { desplazamiento: 20, ruido: 30 });
const s4 = scoreCombinado(ref1, ref4);
verificar('diferencia detectable', s4 < 0.97, `score=${s4.toFixed(3)} (<0.97)`);

// 5. Prenda nueva (color distinto) → rechazo
console.log('5. Prenda nueva (azul vs rojo) → rechazo');
const nueva = remera(AZUL, BLANCO);
const s5 = scoreCombinado(ref1, nueva);
verificar('rechazo correcto', s5 < 0.85, `score=${s5.toFixed(3)} (<0.85)`);

// 6. Prenda nueva, textura muy distinta
console.log('6. Prenda nueva, textura muy distinta');
const nueva2 = remera(ROJO, BLANCO, { ruido: 80, desplazamiento: 40 });
const s6 = scoreCombinado(ref1, nueva2);
verificar('diferencia detectable', s6 < 0.92, `score=${s6.toFixed(3)} (<0.92)`);

// 7. Consistencia determinista
console.log('7. Consistencia determinista');
const s7a = scoreCombinado(ref1, ref1copy);
const s7b = scoreCombinado(ref1, ref1copy);
verificar('determinismo', s7a === s7b, `score=${s7a.toFixed(3)} == ${s7b.toFixed(3)}`);

// 8. Manejo de errores
console.log('8. Manejo de errores');
try {
  const imgMin = crearImagen(2, 2, () => [0, 0, 0]);
  const s8 = scoreCombinado(imgMin, ref1);
  verificar('imagen mínima sin crash', true, `score=${s8.toFixed(3)}`);
} catch {
  verificar('imagen mínima sin crash', false, 'lanzó excepción');
}

console.log(`\n═══ Resultado: ${pasaron} ✅ / ${fallaron} ❌ de ${pasaron + fallaron} ═══\n`);
console.log('Observaciones:');
console.log('- Imágenes sintéticas (rectángulos de color). NO sustituyen fotos reales.');
console.log('- Umbrales calibrados para estas imágenes. Ver MOTOR-VISUAL.md.\n');

if (fallaron > 0) process.exit(1);
