/**
 * Contrato del proxy de acceso móvil. No abre la red ni imprime claves.
 * node --import ../motor-visual/tests/ts-loader.mjs tests/proxy-movil.mjs
 */
import { readFileSync } from 'node:fs';
import {
  cookieSegura,
  hostPermitido,
  reescribirUrlFirmada,
  urlSupabaseInterna,
  urlSupabaseNavegador,
} from '../lib/acceso-movil.ts';
import { decidirProxy, esClaveAdministrativa } from '../lib/supabase/proxy.ts';

let fallos = 0;
function ok(condicion, mensaje) {
  if (condicion) console.log(`OK ${mensaje}`);
  else {
    fallos += 1;
    console.error(`FALLO ${mensaje}`);
  }
}

const interna = 'http://127.0.0.1:54741';
const base = {
  metodo: 'GET',
  prefijo: 'auth/v1',
  segmentos: ['health'],
  host: '127.0.0.1:3000',
  apikey: 'anon-de-prueba',
  authorization: null,
  acceptProfile: null,
  contentProfile: null,
  claveAdministrativa: 'clave-administrativa-de-prueba',
  urlInterna: interna,
  search: '',
};

ok(hostPermitido('127.0.0.1:3000'), 'el laboratorio local sigue permitido');
ok(hostPermitido('lab.tiendas-stock.com.ar'), 'el subdominio del laboratorio está permitido');
ok(!hostPermitido('proyecto.supabase.co'), 'un host de producción no está permitido');
ok(!hostPermitido('evil.example'), 'un host ajeno no está permitido');
ok(cookieSegura('https') && !cookieSegura('http'), 'la cookie Secure solo se marca bajo HTTPS');

ok(urlSupabaseInterna({ NEXT_PUBLIC_SUPABASE_URL: interna }) === interna, 'Kong local es el destino interno');
ok(urlSupabaseInterna({ NEXT_PUBLIC_SUPABASE_URL: 'https://proyecto.supabase.co' }) === null, 'una URL remota no se usa como destino interno');
ok(urlSupabaseInterna({
  SUPABASE_URL_INTERNA: interna,
  NEXT_PUBLIC_SUPABASE_URL: 'https://lab.tiendas-stock.com.ar',
}) === interna, 'la URL interna manda sobre el nombre público');

ok(urlSupabaseNavegador({ hostname: 'lab.tiendas-stock.com.ar', origin: 'https://lab.tiendas-stock.com.ar' })
  === 'https://lab.tiendas-stock.com.ar', 'el celular usa el origen de la página');
process.env.NEXT_PUBLIC_SUPABASE_URL = interna;
ok(urlSupabaseNavegador({ hostname: '127.0.0.1', origin: 'http://127.0.0.1:3000' }) === interna, 'esta máquina conserva la URL local');

const firmada = `${interna}/storage/v1/object/sign/prendas/a/b.webp?token=abc`;
ok(reescribirUrlFirmada(firmada, 'https://lab.tiendas-stock.com.ar')
  === 'https://lab.tiendas-stock.com.ar/storage/v1/object/sign/prendas/a/b.webp?token=abc', 'la foto firmada sale por el mismo origen');
ok(reescribirUrlFirmada(firmada, 'http://127.0.0.1:3000') === firmada, 'el acceso local no reescribe la firma');
ok(reescribirUrlFirmada('https://proyecto.supabase.co/storage/v1/object/sign/x', 'https://lab.tiendas-stock.com.ar')
  .startsWith('https://proyecto.supabase.co'), 'no se reescribe una URL que no es local');

ok(decidirProxy(base).destino === `${interna}/auth/v1/health`, 'auth de salud llega a Kong local');
ok(decidirProxy({ ...base, prefijo: 'rest/v1', segmentos: ['piezas'], search: '?select=id' }).destino
  === `${interna}/rest/v1/piezas?select=id`, 'REST llega a Kong local');
ok(decidirProxy({ ...base, prefijo: 'storage/v1', segmentos: ['object', 'sign', 'prendas', 'a.webp'] }).estado === 200, 'una foto firmada está permitida');

ok(decidirProxy({ ...base, segmentos: ['admin', 'users'] }).estado === 403, 'el admin de Auth queda rechazado');
ok(decidirProxy({ ...base, prefijo: 'storage/v1', segmentos: ['s3', 'balde'] }).estado === 403, 'S3 queda rechazado');
ok(decidirProxy({ ...base, prefijo: 'storage/v1', segmentos: ['bucket'] }).estado === 403, 'administrar baldes queda rechazado');
ok(decidirProxy({ ...base, prefijo: 'graphql/v1', segmentos: ['consulta'] }).estado === 403, 'GraphQL no se publica');
ok(decidirProxy({ ...base, segmentos: ['..', 'rest'] }).estado === 403, 'un salto de ruta queda rechazado');
ok(decidirProxy({ ...base, metodo: 'TRACE' }).estado === 403, 'TRACE queda rechazado');
ok(decidirProxy({ ...base, host: 'evil.example' }).estado === 404, 'un host ajeno no usa el proxy');
ok(decidirProxy({ ...base, urlInterna: 'https://proyecto.supabase.co' }).estado === 404, 'el proxy no sale hacia un Supabase remoto');
ok(decidirProxy({ ...base, urlInterna: 'http://10.0.0.8:54741' }).estado === 404, 'el proxy no sale de esta máquina');
ok(decidirProxy({ ...base, acceptProfile: 'auth' }).estado === 403, 'otro esquema de PostgREST queda rechazado');
ok(decidirProxy({ ...base, apikey: 'clave-administrativa-de-prueba' }).estado === 403, 'la clave administrativa no atraviesa el proxy');
ok(decidirProxy({ ...base, authorization: 'Bearer clave-administrativa-de-prueba' }).estado === 403, 'un bearer administrativo queda rechazado');
ok(esClaveAdministrativa('otra-clave', 'clave-administrativa-de-prueba') === false, 'una clave distinta no se confunde');
ok(decidirProxy({ ...base, search: `?${'a'.repeat(9000)}` }).estado === 403, 'una consulta enorme queda rechazada');

const cliente = readFileSync(new URL('../lib/supabase/client.ts', import.meta.url), 'utf8');
const proxy = readFileSync(new URL('../lib/supabase/proxy.ts', import.meta.url), 'utf8');
ok(!cliente.includes('SERVICE_ROLE') && !cliente.includes('service_role'), 'el navegador no menciona la clave administrativa');
ok(proxy.includes('esClaveAdministrativa'), 'el proxy compara la clave administrativa antes de reenviar');
ok(!['55442', '55443', '55444', '55447', '54742', '54743', '54744', '54747'].some((puerto) => proxy.includes(puerto)), 'el proxy no nombra los puertos administrativos');

if (fallos > 0) {
  console.error(`${fallos} comprobaciones fallaron`);
  process.exit(1);
}
console.log('proxy móvil: todas las comprobaciones pasaron');
