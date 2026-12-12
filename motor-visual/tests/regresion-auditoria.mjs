/**
 * Regresión de los defectos de la auditoría 2A.4.
 * Imágenes sintéticas. No mide precisión sobre fotos reales.
 *
 * node --import ./tests/ts-loader.mjs tests/regresion-auditoria.mjs
 */

import {
  IndiceVisual,
  MotorInventario,
  crearMotorVisualParaInventario,
  extraerCaracteristicas,
  serializarCaracteristicas,
  deserializarCaracteristicas,
  FORMATO_DESCRIPTOR,
  CONFIRMACION_HUMANA_OBLIGATORIA,
} from '../src/index.ts';

let pasaron = 0;
let fallaron = 0;
function verificar(nombre, condicion, detalle) {
  if (condicion) {
    console.log(`  OK ${nombre} — ${detalle}`);
    pasaron += 1;
  } else {
    console.log(`  FALLO ${nombre} — ${detalle}`);
    fallaron += 1;
  }
}

function crearImagen(w, h, fn) {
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

const limitar = (v) => Math.min(255, Math.max(0, Math.round(v)));

function prenda({ color, fondo, brillo = 1, forma = 'remera', ruido = 8 }) {
  return crearImagen(256, 256, (x, y) => {
    const ancho = forma === 'pantalon' ? 60 : 96;
    const alto = forma === 'pantalon' ? 130 : 110;
    const enPrenda = Math.abs(x - 128) < ancho && Math.abs(y - 128) < alto;
    if (!enPrenda) return fondo;
    const n = (Math.sin(x * 0.15) + Math.cos(y * 0.12)) * ruido * 0.5;
    return [
      limitar(color[0] * brillo + n),
      limitar(color[1] * brillo + n),
      limitar(color[2] * brillo + n),
    ];
  });
}

function extraer(img) {
  const r = extraerCaracteristicas(img);
  if (!r.ok) throw new Error(r.error.codigo);
  return r.valor;
}

const azul = extraer(prenda({ color: [30, 90, 200], fondo: [250, 250, 250] }));
const azulClaro = extraer(prenda({ color: [30, 90, 200], fondo: [250, 250, 250], brillo: 1.25 }));
const rojo = extraer(prenda({ color: [200, 40, 40], fondo: [250, 250, 250] }));
const oscura = extraer(prenda({ color: [15, 15, 25], fondo: [5, 5, 8], forma: 'pantalon', ruido: 2 }));

console.log('\nRegresión auditoría 2A.4\n');

{
  const indice = new IndiceVisual();
  const vacio = indice.buscarConCaracteristicas(azul);
  verificar('catálogo vacío', vacio.sugerencia === 'catalogo_vacio' && vacio.mejor === null && vacio.candidatos.length === 0, vacio.sugerencia);
}

{
  const indice = new IndiceVisual();
  indice.agregar({ id: 'solo', modeloId: 'modelo-a', caracteristicas: azul });
  const res = indice.buscarConCaracteristicas(azul);
  verificar(
    'un solo modelo idéntico no es fuerte',
    res.sugerencia === 'revisar_candidatos' && res.requiereConfirmacion === true && res.mejor?.referencia.modeloId === 'modelo-a',
    `${res.sugerencia} score=${res.mejor?.similitud.score.toFixed(3)}`
  );
  const ajena = indice.buscarConCaracteristicas(rojaComo(rojo));
  verificar(
    'un solo modelo distinto no es fuerte',
    ajena.sugerencia !== 'coincidencia_fuerte' && ajena.requiereConfirmacion === true,
    `${ajena.sugerencia} score=${ajena.candidatos[0]?.similitud.score.toFixed(3)}`
  );
}

function rojaComo(car) {
  return car;
}

{
  const indice = new IndiceVisual();
  indice.agregar({ id: 'a', modeloId: 'modelo-a', caracteristicas: azul });
  indice.agregar({ id: 'b', modeloId: 'modelo-b', caracteristicas: oscura });
  const res = indice.buscarConCaracteristicas(azul);
  verificar(
    'dos modelos separados pueden etiquetar fuerte y siguen pidiendo confirmación',
    res.sugerencia === 'coincidencia_fuerte' && res.requiereConfirmacion === CONFIRMACION_HUMANA_OBLIGATORIA,
    `${res.sugerencia} margen=${(res.candidatos[0].similitud.score - res.candidatos[1].similitud.score).toFixed(3)}`
  );
  const motor = new MotorInventario();
  motor.sincronizar([
    { referenciaId: 'a', modeloId: 'modelo-a', caracteristicas: azul },
    { referenciaId: 'b', modeloId: 'modelo-b', caracteristicas: oscura },
  ]);
  const det = await motor.sugerirDetallado({
    data: prenda({ color: [30, 90, 200], fondo: [250, 250, 250] }).pixels,
    width: 256,
    height: 256,
  });
  verificar('el detalle no falla', det.ok, det.ok ? 'ok' : det.error.codigo);
  if (det.ok) {
    verificar(
      'el segundo candidato no hereda la etiqueta fuerte',
      det.valor.sugerencias[0]?.estado === 'coincidencia_fuerte' &&
        det.valor.sugerencias[1]?.estado === 'revisar_candidatos' &&
        det.valor.sugerencia === 'coincidencia_fuerte',
      det.valor.sugerencias.map((s) => `${s.modeloId}:${s.estado}`).join(' ')
    );
    verificar(
      'la decisión viaja en el adaptador',
      det.valor.requiereConfirmacion === true && typeof det.valor.motivo === 'string',
      det.valor.sugerencia
    );
  }
}

{
  const indice = new IndiceVisual();
  indice.agregar({ id: 'foto-1', modeloId: 'modelo-a', varianteId: 'talle-m', caracteristicas: azul });
  indice.agregar({ id: 'foto-2', modeloId: 'modelo-a', varianteId: 'talle-l', caracteristicas: azulClaro });
  indice.agregar({ id: 'foto-b', modeloId: 'modelo-b', caracteristicas: rojo });
  const res = indice.buscarConCaracteristicas(azul);
  const ids = res.candidatos.map((c) => c.referencia.modeloId);
  verificar(
    'varias fotos del mismo modelo ocupan un solo puesto',
    ids.filter((id) => id === 'modelo-a').length === 1 && ids[0] === 'modelo-a',
    ids.join(',')
  );
  verificar(
    'variantes distintas del mismo modelo no se infieren',
    res.candidatos[0].varianteId === null && res.candidatos[0].fotosAgrupadas === 2,
    `variante=${res.candidatos[0].varianteId} fotos=${res.candidatos[0].fotosAgrupadas}`
  );
}

{
  const indice = new IndiceVisual();
  indice.agregar({ id: 'p', modeloId: 'pantalon', caracteristicas: extraer(prenda({ color: [30, 90, 200], fondo: [250, 250, 250], forma: 'pantalon' })) });
  indice.agregar({ id: 'r', modeloId: 'remera', caracteristicas: rojo });
  const res = indice.buscarConCaracteristicas(azul);
  verificar(
    'colores parecidos con otra forma no se deciden solos',
    res.sugerencia === 'revisar_candidatos',
    res.sugerencia
  );
}

{
  const base = serializarCaracteristicas(azul);
  const nan = deserializarCaracteristicas({
    ...base,
    momentos: { ...base.momentos, mediaR: Number.NaN },
  });
  const inf = deserializarCaracteristicas({
    ...base,
    momentos: { ...base.momentos, mediaG: Number.POSITIVE_INFINITY },
  });
  const enorme = deserializarCaracteristicas({
    ...base,
    descriptor: Array.from({ length: 80000 }, () => 0.1),
  });
  const rango = deserializarCaracteristicas({
    ...base,
    histH: base.histH.map((v, i) => (i === 0 ? 4 : v)),
  });
  verificar('NaN rechazado', !nan.ok && nan.error.codigo === 'DESCRIPTOR_INVALIDO', nan.ok ? 'aceptó' : nan.error.codigo);
  verificar('Infinity rechazado', !inf.ok && inf.error.codigo === 'DESCRIPTOR_INVALIDO', inf.ok ? 'aceptó' : inf.error.codigo);
  verificar('vector combinado excesivo rechazado', !enorme.ok, enorme.ok ? 'aceptó' : enorme.error.codigo);
  verificar('bin fuera de rango rechazado', !rango.ok && rango.error.codigo === 'DESCRIPTOR_INVALIDO', rango.ok ? 'aceptó' : rango.error.codigo);
  verificar('formato actual', base.formato === FORMATO_DESCRIPTOR && !('descriptor' in base), `formato=${base.formato}`);
}

{
  const rota = extraerCaracteristicas({ pixels: new Uint8ClampedArray(8), width: 64, height: 64 });
  verificar('imagen corrupta rechazada', !rota.ok && rota.error.codigo === 'DIMENSION_INVALIDA', rota.ok ? 'aceptó' : rota.error.codigo);
}

{
  const fabrica = crearMotorVisualParaInventario();
  verificar('la fábrica puede recibir catálogo', typeof fabrica.sincronizar === 'function' && typeof fabrica.cargarCatalogo === 'function', Object.keys(fabrica).join(','));
  const basura = await fabrica.sugerir(new Blob([Uint8Array.from([1, 2, 3, 4])], { type: 'image/jpeg' }));
  verificar(
    'blob inválido no se disfraza de lista vacía',
    basura.ok === false && basura.error.codigo === 'IMAGEN_INVALIDA',
    basura.ok ? 'ok inesperado' : basura.error.codigo
  );
  const conCatalogo = crearMotorVisualParaInventario({
    catalogo: [{ referenciaId: 'a', modeloId: 'modelo-a', caracteristicas: azul }],
  });
  const consulta = await conCatalogo.sugerirDetallado({
    data: prenda({ color: [30, 90, 200], fondo: [250, 250, 250] }).pixels,
    width: 256,
    height: 256,
  });
  verificar(
    'el catálogo inicial se usa y no identifica solo',
    consulta.ok && consulta.valor.sugerencia === 'revisar_candidatos' && consulta.valor.sugerencias.length === 1,
    consulta.ok ? consulta.valor.sugerencia : consulta.error.codigo
  );
}

{
  const indice = new IndiceVisual();
  indice.agregar({ id: 'a', modeloId: 'modelo-a', caracteristicas: azul });
  const lejos = indice.buscarConCaracteristicas(oscura);
  verificar(
    'prenda muy distinta sigue siendo prenda_nueva y no ofrece mejor modelo',
    lejos.sugerencia === 'prenda_nueva' && lejos.mejor === null,
    `${lejos.sugerencia} puntaje=${lejos.candidatos[0]?.similitud.score.toFixed(3)}`
  );
}

console.log(`\n${pasaron} OK / ${fallaron} FALLOS\n`);
process.exit(fallaron > 0 ? 1 : 0);
