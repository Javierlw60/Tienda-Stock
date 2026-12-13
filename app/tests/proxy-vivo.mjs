/**
 * Comprueba el proxy contra el laboratorio ya iniciado.
 * No imprime claves, tokens ni contraseñas.
 * node tests/proxy-vivo.mjs
 */
import { readFileSync } from 'node:fs';
import { createServerClient } from '@supabase/ssr';
import sharp from 'sharp';

const base = 'http://127.0.0.1:3000';
const env = Object.fromEntries(
  readFileSync(new URL('../.env.lab', import.meta.url), 'utf8')
    .split(/\r?\n/)
    .filter((linea) => linea && !linea.startsWith('#') && linea.includes('='))
    .map((linea) => {
      const corte = linea.indexOf('=');
      return [linea.slice(0, corte), linea.slice(corte + 1)];
    }),
);

let fallos = 0;
function ok(condicion, mensaje) {
  if (condicion) console.log(`OK ${mensaje}`);
  else {
    fallos += 1;
    console.error(`FALLO ${mensaje}`);
  }
}

function jarra() {
  const cookies = new Map();
  return {
    cookies,
    encabezado() {
      return [...cookies.entries()].map(([nombre, valor]) => `${nombre}=${valor}`).join('; ');
    },
    cliente(url) {
      return createServerClient(url, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
        cookieOptions: { name: 'sb-tienda-stock-auth', path: '/', sameSite: 'lax', secure: false },
        cookies: {
          getAll: () => [...cookies.entries()].map(([name, value]) => ({ name, value })),
          setAll: (lista) => lista.forEach(({ name, value }) => cookies.set(name, value)),
        },
      });
    },
  };
}

async function entrar(email) {
  const sesion = jarra();
  const { data, error } = await sesion.cliente(base).auth.signInWithPassword({
    email,
    password: env.LAB_PASSWORD,
  });
  if (error || !data.session) throw new Error(`no se pudo entrar (${email.split('@')[0]})`);
  return { sesion, token: data.session.access_token };
}

const cabecera = {
  apikey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  'content-type': 'application/json',
};

const admin = await fetch(`${base}/auth/v1/admin/users`, { headers: cabecera });
ok(admin.status === 403, `admin de Auth rechazado (${admin.status})`);

const s3 = await fetch(`${base}/storage/v1/s3/balde`, { headers: cabecera });
ok(s3.status === 403, `S3 rechazado (${s3.status})`);

const balde = await fetch(`${base}/storage/v1/bucket`, { headers: cabecera });
ok(balde.status === 403, `administración de baldes rechazada (${balde.status})`);

const servicio = await fetch(`${base}/auth/v1/health`, {
  headers: { ...cabecera, apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}` },
});
ok(servicio.status === 403, `clave administrativa rechazada (${servicio.status})`);

const ajeno = await fetch(`${base}/rest/v1/piezas?select=id`, {
  headers: { ...cabecera, 'x-forwarded-host': 'evil.example' },
});
ok(ajeno.status === 404, `host ajeno rechazado (${ajeno.status})`);

const laboratorioAjeno = await fetch(`${base}/app/laboratorio`, { headers: { 'x-forwarded-host': 'evil.example' } });
ok(laboratorioAjeno.status === 404, `laboratorio en host ajeno responde 404 (${laboratorioAjeno.status})`);

const laboratorioLocal = await fetch(`${base}/app/laboratorio`);
ok(laboratorioLocal.status === 200, `laboratorio local sigue publicado (${laboratorioLocal.status})`);

const laboratorioTunel = await fetch(`${base}/app/laboratorio`, {
  headers: { 'x-forwarded-host': 'lab.tiendas-stock.com.ar', 'x-forwarded-proto': 'https' },
});
ok(laboratorioTunel.status === 200, `laboratorio del subdominio no queda apagado (${laboratorioTunel.status})`);

const elena = await entrar('elena.alfa@tienda-stock.test');
const bruno = await entrar('bruno.beta@tienda-stock.test');

async function contar(token, tabla) {
  const respuesta = await fetch(`${base}/rest/v1/${tabla}?select=id`, {
    headers: { ...cabecera, authorization: `Bearer ${token}`, prefer: 'count=exact' },
  });
  const total = respuesta.headers.get('content-range') || '';
  return { estado: respuesta.status, total };
}

const piezasElena = await contar(elena.token, 'piezas');
const piezasBruno = await contar(bruno.token, 'piezas');
ok(piezasElena.estado === 200 && piezasElena.total.endsWith('/29'), `Elena ve 29 prendas (${piezasElena.total})`);
ok(piezasBruno.estado === 200 && piezasBruno.total.endsWith('/3'), `Bruno ve 3 prendas (${piezasBruno.total})`);

const fotosElena = await fetch(`${base}/rest/v1/fotografias?select=ruta&limit=1`, {
  headers: { ...cabecera, authorization: `Bearer ${elena.token}` },
});
const rutas = await fotosElena.json();
const ruta = rutas?.[0]?.ruta;
ok(fotosElena.status === 200 && typeof ruta === 'string', 'Elena puede leer una ruta de su foto');

const fotosBruno = await fetch(`${base}/rest/v1/fotografias?select=ruta`, {
  headers: { ...cabecera, authorization: `Bearer ${bruno.token}` },
});
const ajenas = await fotosBruno.json();
ok(fotosBruno.status === 200 && Array.isArray(ajenas) && ajenas.length === 0, 'Bruno no ve fotos del otro comercio');

const firma = await fetch(`${base}/storage/v1/object/sign/prendas/${ruta}`, {
  method: 'POST',
  headers: { ...cabecera, authorization: `Bearer ${elena.token}`, 'x-forwarded-host': 'lab.tiendas-stock.com.ar' },
  body: JSON.stringify({ expiresIn: 60 }),
});
const firmada = await firma.json();
const firmadaTexto = JSON.stringify(firmada);
ok(firma.status === 200 && !firmadaTexto.includes('127.0.0.1') && !firmadaTexto.includes('localhost'), 'la URL firmada del celular no apunta a esta máquina');

const camino = typeof firmada.signedURL === 'string' ? firmada.signedURL : firmada.signedUrl;
const descarga = await fetch(camino.startsWith('http') ? camino.replace('https://lab.tiendas-stock.com.ar', base) : `${base}/storage/v1${camino}`);
ok(descarga.status === 200 && (descarga.headers.get('content-type') || '').includes('image'), `la foto firmada se descarga (${descarga.status})`);

const firmaAjena = await fetch(`${base}/storage/v1/object/sign/prendas/${ruta}`, {
  method: 'POST',
  headers: { ...cabecera, authorization: `Bearer ${bruno.token}` },
  body: JSON.stringify({ expiresIn: 60 }),
});
ok(firmaAjena.status === 400 || firmaAjena.status === 403, `Bruno no firma la foto de Elena (${firmaAjena.status})`);

const tablero = await fetch(`${base}/app`, { headers: { cookie: elena.sesion.encabezado() } });
const html = await tablero.text();
ok(tablero.status === 200 && html.includes('29'), `la sesión de Elena abre el inventario (${tablero.status})`);

const ingreso = await fetch(`${base}/app/ingreso`, { headers: { cookie: elena.sesion.encabezado() } });
const ingresoHtml = await ingreso.text();
ok(ingreso.status === 200 && ingresoHtml.includes('todavía no está conectado'), 'el ingreso sigue sin reconocimiento visual');

const modelo = await fetch(`${base}/api/laboratorio/modelos`, {
  method: 'POST',
  headers: { cookie: elena.sesion.encabezado(), 'content-type': 'application/json' },
  body: JSON.stringify({ nombre: 'Prueba móvil', conjunto: 'evaluacion', presencia: 'fuera', nota: '' }),
});
const modeloJson = await modelo.json();
ok(modelo.status === 200 && modeloJson.id, `se puede crear un modelo de prueba (${modelo.status})`);

if (modeloJson.id) {
  const imagen = await sharp({
    create: { width: 64, height: 64, channels: 3, background: { r: 180, g: 40, b: 40 } },
  }).webp().toBuffer();
  const formulario = new FormData();
  formulario.set('modeloId', modeloJson.id);
  formulario.set('archivo', new Blob([imagen], { type: 'image/webp' }), 'prueba.webp');
  const carga = await fetch(`${base}/api/laboratorio/fotos`, {
    method: 'POST',
    headers: { cookie: elena.sesion.encabezado() },
    body: formulario,
  });
  if (carga.status !== 200) {
    const detalle = await carga.json().catch(() => null);
    console.error('detalle carga:', detalle?.error ?? carga.status);
  }
  ok(carga.status === 200, `se carga una fotografía (${carga.status})`);
  const borrar = await fetch(`${base}/api/laboratorio/modelos/${modeloJson.id}`, {
    method: 'DELETE',
    headers: { cookie: elena.sesion.encabezado() },
  });
  ok(borrar.status === 200, `el modelo de prueba se elimina (${borrar.status})`);
}

const seguro = await fetch(`${base}/app`, {
  headers: {
    cookie: elena.sesion.encabezado(),
    'x-forwarded-proto': 'https',
    'x-forwarded-host': 'lab.tiendas-stock.com.ar',
  },
});
const cookieHttps = seguro.headers.getSetCookie?.() ?? [];
ok(
  cookieHttps.length === 0 || cookieHttps.every((cookie) => cookie.toLowerCase().includes('secure')),
  'bajo HTTPS las cookies de sesión llevan Secure',
);

if (fallos > 0) {
  console.error(`${fallos} comprobaciones fallaron`);
  process.exit(1);
}
console.log('acceso móvil en vivo: todas las comprobaciones pasaron');
