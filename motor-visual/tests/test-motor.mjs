/**
 * Pruebas sintéticas del Motor Visual — ejecutan el código TypeScript canónico
 * de src/ (sin copias locales de la lógica).
 *
 * Ejecutar: node --import ./tests/ts-loader.mjs tests/test-motor.mjs
 *
 * ADVERTENCIA HONESTA: estas imágenes son GENERADAS (rectángulos, patrones,
 * ruido). Prueban comportamiento y robustez del algoritmo, pero NO sustituyen
 * la evaluación con fotos reales (ver tests/eval-motor.mjs). Las métricas de
 * aquí no deben citarse como precisión de producción.
 */

import {
  extraerCaracteristicas,
  calcularSimilitud,
  IndiceVisual,
  serializarCaracteristicas,
  deserializarCaracteristicas,
  requiereRegeneracion,
  CONFIG_POR_DEFECTO,
  FORMATO_DESCRIPTOR,
  BITS_PHASH,
  DIMS_LAYOUT,
} from '../src/index.ts';

// ─── Utilidades de imágenes sintéticas ─────────────────────────────

function crearImagen(w, h, fn) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fn(x, y);
      const i = (y * w + x) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
  }
  return { pixels: data, width: w, height: h };
}

const limitar = (v) => Math.min(255, Math.max(0, Math.round(v)));

/**
 * Prenda genérica: rectángulo de color con "cuello" y textura de rayas.
 * `forma` controla proporciones para simular modelos distintos.
 */
function prenda({ color, fondo, ruido = 8, brillo = 1, desplazamiento = 0, forma = 'remera', rayas = 0.5, tam = 1 }) {
  return crearImagen(256, 256, (x, y) => {
    const cx = 128 + desplazamiento;
    const ancho = (forma === 'remera' ? 96 : forma === 'pantalon' ? 60 : 80) * tam;
    const alto = (forma === 'remera' ? 110 : forma === 'pantalon' ? 130 : 100) * tam;
    const enPrenda = Math.abs(x - cx) < ancho && Math.abs(y - 128) < alto;
    if (!enPrenda) return fondo;
    // Cuello: hueco arriba en el centro (estructura que distingue modelos).
    const cuello = forma !== 'pantalon' && Math.abs(x - cx) < 18 && y < 128 - alto + 16;
    if (cuello) return fondo;
    const textura = Math.sin(x * 0.35 * rayas) * 10;
    const n = (Math.sin(x * 0.15) + Math.cos(y * 0.12)) * ruido * 0.5;
    return [
      limitar(color[0] * brillo + n + textura),
      limitar(color[1] * brillo + n + textura),
      limitar(color[2] * brillo + n + textura),
    ];
  });
}

function conRuido(img, intensidad) {
  return crearImagen(img.width, img.height, (x, y) => {
    const i = (y * img.width + x) * 4;
    const n = (Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
    return [
      limitar(img.pixels[i] + n * intensidad),
      limitar(img.pixels[i + 1] + n * intensidad),
      limitar(img.pixels[i + 2] + n * intensidad),
    ];
  });
}

function desenfocar(img, radio = 2) {
  const { width: w, height: h, pixels } = img;
  return crearImagen(w, h, (x, y) => {
    let sr = 0, sg = 0, sb = 0, n = 0;
    for (let dy = -radio; dy <= radio; dy++) {
      for (let dx = -radio; dx <= radio; dx++) {
        const xx = Math.min(w - 1, Math.max(0, x + dx));
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        const i = (yy * w + xx) * 4;
        sr += pixels[i]; sg += pixels[i + 1]; sb += pixels[i + 2]; n++;
      }
    }
    return [sr / n, sg / n, sb / n];
  });
}

function extraer(img) {
  const r = extraerCaracteristicas(img);
  if (!r.ok) throw new Error(`extracción falló: ${r.error.codigo} ${r.error.detalle}`);
  return r.valor;
}

const PESOS = CONFIG_POR_DEFECTO.pesos;
const score = (a, b) => calcularSimilitud(a, b, PESOS).score;

// ─── Verificador ───────────────────────────────────────────────────

let pasaron = 0, fallaron = 0;
function verificar(nombre, condicion, detalle) {
  if (condicion) { console.log(`  ✅ ${nombre} — ${detalle}`); pasaron++; }
  else { console.log(`  ❌ ${nombre} — ${detalle}`); fallaron++; }
}

console.log('\n═══ Pruebas sintéticas del Motor Visual (código canónico TS) ═══\n');

// ─── 1. Consistencia básica ───────────────────────────────────────

console.log('1. Consistencia básica');
{
  const a = extraer(prenda({ color: [200, 40, 40], fondo: [240, 240, 240] }));
  const b = extraer(prenda({ color: [200, 40, 40], fondo: [240, 240, 240] }));
  verificar('misma prenda, misma foto', score(a, b) > 0.99, `score=${score(a, b).toFixed(3)}`);
  verificar('pHash de 63 bits', BITS_PHASH === 63 && a.hash < 2n ** 63n, `bits=${BITS_PHASH}`);
  verificar('layout tiene las dims canónicas', a.layout.celdas.length === DIMS_LAYOUT, `${a.layout.celdas.length}`);

  const c = extraer(prenda({ color: [200, 40, 40], fondo: [240, 240, 240] }));
  verificar('determinista', score(a, c) === score(a, b), 'mismo score en corridas idénticas');
}

// ─── 2. Robustez declarada ────────────────────────────────────────
// Contrato: la variación (luz, fondo, distancia, calidad) puede bajar el score,
// pero la prenda correcta debe seguir siendo el MEJOR candidato y el motor no
// debe declarar 'prenda_nueva'. Los números se informan, no se inventan.

console.log('\n2. Robustez (iluminación, fondo, distancia, calidad)');

{
  const ref = extraer(prenda({ color: [30, 90, 200], fondo: [250, 250, 250] }));
  const indice = new IndiceVisual();
  indice.agregar({ id: 'modelo-a', modeloId: 'modelo-a', caracteristicas: ref });

  const casos = [
    ['cambio de iluminación', prenda({ color: [30, 90, 200], fondo: [250, 250, 250], brillo: 1.35 })],
    ['cambio de fondo', prenda({ color: [30, 90, 200], fondo: [20, 20, 20] })],
    ['distinta distancia (más lejos)', prenda({ color: [30, 90, 200], fondo: [250, 250, 250], tam: 0.7 })],
    ['baja calidad (ruido + desenfoque)', desenfocar(conRuido(prenda({ color: [30, 90, 200], fondo: [250, 250, 250] }), 45), 2)],
    ['prenda doblada (parcial)', prenda({ color: [30, 90, 200], fondo: [250, 250, 250], tam: 0.85, desplazamiento: 24 })],
  ];

  for (const [nombre, img] of casos) {
    const res = indice.buscarConCaracteristicas(extraer(img));
    const mejor = res.candidatos[0];
    verificar(
      nombre,
      mejor?.referencia.id === 'modelo-a' && res.sugerencia !== 'prenda_nueva',
      `score=${mejor.similitud.score.toFixed(3)} estado=${res.sugerencia}`
    );
  }
}

// ─── 3. Discriminación y casos ambiguos ───────────────────────────
// Lo que el motor puede prometer: no decidir automáticamente cuando hay dos
// candidatos casi igual de parecidos (ventana mínima) y entregar el top-3 con
// el desglose para que el comerciante decida. NO promete ordenar perfecto
// prendas del mismo modelo en distinto color: eso es una LIMITACIÓN conocida.

console.log('\n3. Discriminación entre modelos distintos');

{
  const remeraAzul = extraer(prenda({ color: [30, 90, 200], fondo: [250, 250, 250] }));
  const pantalonAzul = extraer(prenda({ color: [30, 90, 200], fondo: [250, 250, 250], forma: 'pantalon' }));
  const remeraRoja = extraer(prenda({ color: [200, 40, 40], fondo: [250, 250, 250] }));

  const indice = new IndiceVisual();
  indice.agregar({ id: 'pantalon-azul', modeloId: 'pantalon-azul', caracteristicas: pantalonAzul });
  indice.agregar({ id: 'remera-roja', modeloId: 'remera-roja', caracteristicas: remeraRoja });

  const res = indice.buscarConCaracteristicas(remeraAzul);
  const ids = res.candidatos.map((c) => c.referencia.id);

  verificar(
    'ambigüedad no se decide sola (ventana mínima)',
    res.sugerencia === 'revisar_candidatos',
    `sugerencia=${res.sugerencia} margen=${(res.candidatos[0].similitud.score - res.candidatos[1].similitud.score).toFixed(3)}`
  );
  verificar(
    'los dos candidatos plausibles entran en el top-3',
    ids.includes('pantalon-azul') && ids.includes('remera-roja'),
    `top=${ids.join(', ')}`
  );

  const mismoColorDistintoModelo = score(remeraAzul, pantalonAzul);
  const mismoModeloDistintoColor = score(remeraAzul, remeraRoja);
  console.log(
    `    ℹ️ conocido: mismo color/distinto modelo (${mismoColorDistintoModelo.toFixed(3)}) vs ` +
    `mismo modelo/distinto color (${mismoModeloDistintoColor.toFixed(3)}) — ` +
    'el motor clásico pondera color; documentado como limitación.'
  );

  const rayada = extraer(prenda({ color: [30, 90, 200], fondo: [250, 250, 250], rayas: 1.6 }));
  const idx2 = new IndiceVisual();
  idx2.agregar({ id: 'lisa', modeloId: 'lisa', caracteristicas: remeraAzul });
  const res2 = idx2.buscarConCaracteristicas(rayada);
  verificar(
    'estampado parecido con un solo candidato no se decide solo si no supera umbral fuerte',
    res2.sugerencia === 'coincidencia_fuerte' || res2.sugerencia === 'revisar_candidatos',
    `score=${res2.candidatos[0].similitud.score.toFixed(3)} estado=${res2.sugerencia}`
  );
}

// ─── 4. Decisiones del índice (estados) ───────────────────────────

console.log('\n4. Decisiones: coincidencia fuerte, revisión manual, prenda nueva');

{
  const ref = extraer(prenda({ color: [30, 90, 200], fondo: [250, 250, 250] }));
  const indice = new IndiceVisual();
  indice.agregar({ id: 'modelo-a', modeloId: 'modelo-a', caracteristicas: ref });

  const misma = indice.buscarConCaracteristicas(extraer(prenda({ color: [30, 90, 200], fondo: [250, 250, 250], brillo: 1.2 })));
  verificar(
    'un solo modelo, aunque se parezca, no es coincidencia_fuerte',
    misma.sugerencia === 'revisar_candidatos' && misma.requiereConfirmacion === true && misma.mejor != null,
    `score=${misma.mejor?.similitud.score.toFixed(3)} estado=${misma.sugerencia}`
  );

  const desconocida = indice.buscarConCaracteristicas(extraer(prenda({ color: [10, 220, 10], fondo: [250, 250, 250], forma: 'pantalon', rayas: 1.4 })));
  verificar(
    'prenda desconocida NUNCA es coincidencia_fuerte',
    desconocida.sugerencia !== 'coincidencia_fuerte',
    `score=${desconocida.candidatos[0]?.similitud.score.toFixed(3) ?? '—'} estado=${desconocida.sugerencia}`
  );

  // Contra un catálogo sin nada parecido (fondo oscuro, forma distinta), el
  // score cae por debajo del umbral débil → prenda_nueva explícita.
  const oscura = extraer(prenda({ color: [15, 15, 25], fondo: [5, 5, 8], forma: 'pantalon', tam: 0.55, ruido: 2 }));
  const resOscura = indice.buscarConCaracteristicas(oscura);
  verificar(
    'prenda muy distinta → prenda_nueva y sin "mejor" sugerido',
    resOscura.sugerencia === 'prenda_nueva' && resOscura.mejor === null,
    `score=${resOscura.candidatos[0]?.similitud.score.toFixed(3) ?? '—'} estado=${resOscura.sugerencia}`
  );

  // Dos candidatos casi idénticos → el margen obliga a revisión manual.
  const indice2 = new IndiceVisual();
  indice2.agregar({ id: 'gemelo-1', modeloId: 'gemelo-1', caracteristicas: ref });
  indice2.agregar({
    id: 'gemelo-2', modeloId: 'gemelo-2',
    caracteristicas: extraer(prenda({ color: [31, 91, 201], fondo: [250, 250, 250], ruido: 8.5 })),
  });
  const consulta = indice2.buscarConCaracteristicas(extraer(prenda({ color: [30, 90, 200], fondo: [250, 250, 250] })));
  const margen = consulta.candidatos[0].similitud.score - consulta.candidatos[1].similitud.score;
  verificar(
    'candidatos casi idénticos → revisar_candidatos (no fuerte)',
    consulta.sugerencia === 'revisar_candidatos',
    `sugerencia=${consulta.sugerencia} margen=${margen.toFixed(4)}`
  );

  verificar('no infiere variante/talle', misma.candidatos.every((c) => c.varianteId === null), 'varianteId=null sin dato del catálogo');
  verificar('los candidatos traen explicación legible', misma.candidatos.every((c) => typeof c.explicacion === 'string' && c.explicacion.length > 10), 'explicacion presente');
}

// ─── 5. Serialización versionada ──────────────────────────────────

console.log('\n5. Serialización de descriptores');

{
  const car = extraer(prenda({ color: [30, 90, 200], fondo: [250, 250, 250] }));
  const dato = serializarCaracteristicas(car);
  verificar('formato actual', dato.formato === FORMATO_DESCRIPTOR, `formato=${dato.formato}`);

  const vuelta = deserializarCaracteristicas(JSON.parse(JSON.stringify(dato)));
  verificar('roundtrip JSON sin pérdida', vuelta.ok && score(car, vuelta.valor) > 0.999, vuelta.ok ? `score=${score(car, vuelta.valor).toFixed(5)}` : String(vuelta.error));

  const formato2 = { ...dato, formato: 2, descriptor: [0.1, 0.2] };
  verificar('formato 2 pide regeneración', requiereRegeneracion(formato2), 'requiereRegeneracion=true');
  const rechazo2 = deserializarCaracteristicas(formato2);
  verificar(
    'formato 2 → VERSION_DESCRIPTOR',
    !rechazo2.ok && rechazo2.error.codigo === 'VERSION_DESCRIPTOR',
    rechazo2.ok ? 'aceptó formato 2' : rechazo2.error.codigo
  );

  const viejo = { ...dato, formato: 1 };
  verificar('formato anterior detectado', requiereRegeneracion(viejo), 'requiereRegeneracion=true');
  const intento = deserializarCaracteristicas(viejo);
  verificar(
    'formato anterior → error explícito de regeneración',
    !intento.ok && intento.error.codigo === 'VERSION_DESCRIPTOR' && intento.error.detalle.includes('Regener'),
    intento.ok ? 'aceptó formato viejo (mal)' : intento.error.codigo
  );

  const corrupto = deserializarCaracteristicas({ formato: FORMATO_DESCRIPTOR, hash: 'zz' });
  verificar('descriptor corrupto → DESCRIPTOR_INVALIDO', !corrupto.ok && corrupto.error.codigo === 'DESCRIPTOR_INVALIDO', corrupto.ok ? 'aceptó basura' : corrupto.error.codigo);
}

// ─── 6. Manejo de errores ─────────────────────────────────────────

console.log('\n6. Entradas inválidas (continuación manual posible)');

{
  const vacia = extraerCaracteristicas({ pixels: new Uint8ClampedArray(0), width: 0, height: 0 });
  verificar('imagen 0×0 rechazada', !vacia.ok && ['DIMENSION_INVALIDA', 'IMAGEN_VACIA'].includes(vacia.error.codigo), vacia.ok ? 'aceptada' : vacia.error.codigo);

  const minuscula = extraerCaracteristicas({ pixels: new Uint8ClampedArray(4 * 4), width: 4, height: 4 });
  verificar('imagen minúscula rechazada', !minuscula.ok && minuscula.error.codigo === 'DIMENSION_INVALIDA', minuscula.ok ? 'aceptada' : minuscula.error.codigo);

  const roto = { pixels: new Uint8ClampedArray(10), width: 100, height: 100 };
  const res = extraerCaracteristicas(roto);
  verificar('buffer inconsistente no revienta', !res.ok, res.ok ? 'aceptada' : res.error.codigo);
}

// ─── Resultado ─────────────────────────────────────────────────────

console.log(`\n═══ Resultado: ${pasaron} ✅ / ${fallaron} ❌ de ${pasaron + fallaron} ═══\n`);
console.log('Observaciones:');
console.log('- Imágenes sintéticas (rectángulos con textura). NO sustituyen fotos reales.');
console.log('- Todas las pruebas corren contra src/ (TypeScript canónico), sin copias.');
console.log('- Pesos y umbrales son PROVISIONALES (ver EVALUACION-MOTOR-VISUAL.md).\n');

process.exit(fallaron > 0 ? 1 : 0);
