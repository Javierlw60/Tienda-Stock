/**
 * Contratos del laboratorio visual. No usa la base ni inventa fotos reales.
 * node --import ../motor-visual/tests/ts-loader.mjs tests/laboratorio-visual.mjs
 */
import { readFileSync } from 'node:fs';
import { laboratorioLocalHabilitado } from '../lib/laboratorio/habilitacion.ts';
import { resumirPruebas } from '../lib/laboratorio/estadisticas.ts';
import { presentarConfirmacion } from '../lib/laboratorio/confirmacion.ts';
import { rutaFotoLaboratorio, rutaPerteneceAlComercio } from '../lib/laboratorio/rutas.ts';
import { origenSolicitud } from '../lib/origen.ts';
import { extraerCaracteristicas } from '../../motor-visual/src/features.ts';
import { buscarModelos } from '../lib/laboratorio/buscar.ts';

let fallos = 0;
function ok(condicion, mensaje) {
  if (condicion) console.log(`OK ${mensaje}`);
  else {
    fallos += 1;
    console.error(`FALLO ${mensaje}`);
  }
}

ok(laboratorioLocalHabilitado({
  LABORATORIO_VISUAL: 'local',
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:55441',
}) === true, 'el laboratorio local queda habilitado');
ok(laboratorioLocalHabilitado({
  LABORATORIO_VISUAL: 'local',
  NEXT_PUBLIC_SUPABASE_URL: 'https://proyecto.supabase.co',
}) === false, 'una URL de producción no habilita el laboratorio');
ok(laboratorioLocalHabilitado({
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:55441',
}) === false, 'sin la bandera el laboratorio queda apagado');

const local = new Request('http://127.0.0.1:3000/auth/salir', { headers: { host: '127.0.0.1:3000' } });
ok(origenSolicitud(local) === 'http://127.0.0.1:3000', 'el origen local conserva el puerto 3000');
const celular = new Request('https://lab.tiendas-stock.com.ar/auth/salir', {
  headers: { host: 'lab.tiendas-stock.com.ar', 'x-forwarded-proto': 'https' },
});
ok(origenSolicitud(celular) === 'https://lab.tiendas-stock.com.ar', 'un host con HTTPS no se reescribe a localhost');

const comercio = '11111111-1111-4111-8111-111111111111';
const foto = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const ruta = rutaFotoLaboratorio(comercio, foto);
ok(rutaPerteneceAlComercio(ruta, comercio), 'la ruta propia es del comercio');
ok(!rutaPerteneceAlComercio(ruta, '22222222-2222-4222-8222-222222222222'), 'la ruta de otro comercio se rechaza');
ok(!rutaPerteneceAlComercio('../prendas/foto.webp', comercio), 'una ruta que sale de la carpeta se rechaza');

const resumen = resumirPruebas([
  {
    conjunto: 'evaluacion',
    estado: 'cerrada',
    ninguna: false,
    modeloElegidoId: 'm2',
    candidatos: [{ modeloId: 'm1' }, { modeloId: 'm2' }],
    error: null,
  },
  {
    conjunto: 'calibracion',
    estado: 'cerrada',
    ninguna: true,
    modeloElegidoId: null,
    candidatos: [{ modeloId: 'm9' }],
    error: null,
  },
  {
    conjunto: 'evaluacion',
    estado: 'pendiente',
    ninguna: false,
    modeloElegidoId: null,
    candidatos: [],
    error: null,
  },
]);
ok(resumen.evaluacion.pruebas === 1 && resumen.evaluacion.aciertosTop3 === 1 && resumen.evaluacion.aciertosPrimero === 0, 'la evaluación cuenta el top 3 aparte del primero');
ok(resumen.calibracion.ninguna === 1 && resumen.evaluacion.ninguna === 0, 'la calibración no se suma a la evaluación');

const cinco = [
  { modeloId: 'm1' },
  { modeloId: 'm2' },
  { modeloId: 'm3' },
  { modeloId: 'm4' },
  { modeloId: 'm5' },
];
const cuarto = resumirPruebas([{
  conjunto: 'evaluacion',
  estado: 'cerrada',
  ninguna: false,
  modeloElegidoId: 'm4',
  candidatos: cinco,
  error: null,
}]);
const tercerPuesto = resumirPruebas([{
  conjunto: 'evaluacion',
  estado: 'cerrada',
  ninguna: false,
  modeloElegidoId: 'm3',
  candidatos: cinco,
  error: null,
}]);
ok(cuarto.evaluacion.aciertosTop3 === 0 && cuarto.evaluacion.aciertosPrimero === 0, 'el cuarto puesto no entra en el top 3');
ok(tercerPuesto.evaluacion.aciertosTop3 === 1 && tercerPuesto.evaluacion.aciertosPrimero === 0, 'el tercer puesto sí entra en el top 3');

const guardando = presentarConfirmacion('m2', 'm2', false, 'Es este modelo');
const otro = presentarConfirmacion('m1', 'm2', false, 'Es este modelo');
const confirmado = presentarConfirmacion('m2', 'm2', true, 'Es este modelo');
const ninguna = presentarConfirmacion('ninguna', 'm2', false, 'Ninguna coincidencia es correcta');
ok(guardando.seleccionado && guardando.texto === 'Guardando…' && guardando.deshabilitado, 'solo el candidato elegido muestra que se está guardando');
ok(!otro.seleccionado && otro.deshabilitado && otro.texto === 'Es este modelo', 'los demás quedan deshabilitados sin parecer elegidos');
ok(confirmado.seleccionado && confirmado.texto === 'Confirmado', 'después se muestra confirmado solo en el elegido');
ok(!ninguna.seleccionado && ninguna.deshabilitado, 'ninguna coincidencia no parece elegida si se confirmó un modelo');

function lienzo(rojo, verde, azul) {
  const width = 48;
  const height = 48;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rojo;
    data[i + 1] = verde;
    data[i + 2] = azul;
    data[i + 3] = 255;
  }
  return { pixels: data, width, height };
}
const azul = extraerCaracteristicas(lienzo(20, 40, 180));
const otroAzul = extraerCaracteristicas(lienzo(24, 44, 176));
const rojo = extraerCaracteristicas(lienzo(180, 30, 40));
ok(azul.ok && otroAzul.ok && rojo.ok, 'se extrajeron tres imágenes sintéticas');
if (azul.ok && otroAzul.ok && rojo.ok) {
  const solo = buscarModelos(azul.valor, [{ id: 'f1', modeloId: 'solo', nombre: 'Solo', caracteristicas: otroAzul.valor }]);
  ok(solo.resultado.sugerencia !== 'coincidencia_fuerte' && solo.resultado.requiereConfirmacion === true, 'un solo modelo no se identifica solo');
  const dos = buscarModelos(azul.valor, [
    { id: 'f1', modeloId: 'azul', nombre: 'Azul', caracteristicas: otroAzul.valor },
    { id: 'f2', modeloId: 'rojo', nombre: 'Rojo', caracteristicas: rojo.valor },
  ]);
  ok(dos.resultado.candidatos[0]?.referencia.modeloId === 'azul', 'el ranking devuelve modelos distintos');
  ok(new Set(dos.resultado.candidatos.map((candidato) => candidato.referencia.modeloId)).size === dos.resultado.candidatos.length, 'un modelo no ocupa dos puestos');
}

const motor = readFileSync(new URL('../lib/inventario/motor.ts', import.meta.url), 'utf8');
ok(motor.includes('export const motorVisual: MotorVisual | null = null'), 'el ingreso sigue sin motor conectado');

console.log(fallos === 0 ? 'laboratorio-visual OK' : `${fallos} fallos`);
process.exit(fallos === 0 ? 0 : 1);
