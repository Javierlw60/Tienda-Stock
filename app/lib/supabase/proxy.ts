import { timingSafeEqual } from 'node:crypto';
import { hostPermitido, urlSupabaseInterna, HOST_LABORATORIO } from '../acceso-movil';

const METODOS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']);
const AUTH = new Set([
  'token', 'signup', 'recover', 'user', 'logout', 'verify', 'authorize',
  'callback', 'otp', 'magiclink', 'factors', 'health', 'settings', 'resend',
]);
const MAX_BUSQUEDA = 8192;
const MAX_CUERPO = 8 * 1024 * 1024;

export type DecisionProxy = {
  estado: number;
  error?: string;
  ruta?: string;
  destino?: string;
};

function bearer(valor: string | null): string | null {
  if (!valor) return null;
  const limpio = valor.trim();
  return limpio.toLowerCase().startsWith('bearer ') ? limpio.slice(7).trim() : limpio;
}

export function esClaveAdministrativa(valor: string | null, clave: string | undefined): boolean {
  const recibido = bearer(valor);
  if (!clave || !recibido || recibido.length !== clave.length) return false;
  return timingSafeEqual(Buffer.from(recibido), Buffer.from(clave));
}

function segmentoValido(parte: string): boolean {
  return parte.length > 0
    && parte.length <= 240
    && parte !== '.'
    && parte !== '..'
    && /^[A-Za-z0-9_.-]+$/.test(parte);
}

export function decidirProxy(entrada: {
  metodo: string;
  prefijo: string;
  segmentos?: string[];
  host: string | null;
  apikey: string | null;
  authorization: string | null;
  acceptProfile: string | null;
  contentProfile: string | null;
  claveAdministrativa: string | undefined;
  urlInterna: string | null;
  search: string;
}): DecisionProxy {
  if (!hostPermitido(entrada.host)) return { estado: 404, error: 'Origen no permitido.' };
  if (!METODOS.has(entrada.metodo)) return { estado: 403, error: 'Método no permitido.' };
  if (entrada.prefijo !== 'auth/v1' && entrada.prefijo !== 'rest/v1' && entrada.prefijo !== 'storage/v1') {
    return { estado: 403, error: 'Ruta no permitida.' };
  }
  const segmentos = entrada.segmentos ?? [];
  if (segmentos.length === 0 || !segmentos.every(segmentoValido)) {
    return { estado: 403, error: 'Ruta no permitida.' };
  }
  if (entrada.prefijo === 'auth/v1' && !AUTH.has(segmentos[0])) {
    return { estado: 403, error: 'Ruta no permitida.' };
  }
  if (entrada.prefijo === 'storage/v1' && segmentos[0] !== 'object') {
    return { estado: 403, error: 'Ruta no permitida.' };
  }
  if (entrada.search.length > MAX_BUSQUEDA || /[\r\n]/.test(entrada.search)) {
    return { estado: 403, error: 'Consulta no permitida.' };
  }
  const perfil = (entrada.acceptProfile || entrada.contentProfile || '').trim().toLowerCase();
  if (perfil && perfil !== 'public') return { estado: 403, error: 'Esquema no permitido.' };
  if (
    esClaveAdministrativa(entrada.apikey, entrada.claveAdministrativa)
    || esClaveAdministrativa(entrada.authorization, entrada.claveAdministrativa)
  ) {
    return { estado: 403, error: 'Operación no permitida.' };
  }
  if (!entrada.urlInterna) return { estado: 404, error: 'Supabase interno no disponible.' };
  let base: URL;
  try {
    base = new URL(entrada.urlInterna);
  } catch {
    return { estado: 404, error: 'Supabase interno no disponible.' };
  }
  const loopback = base.hostname === '127.0.0.1' || base.hostname === 'localhost' || base.hostname === '::1';
  if (!loopback || base.protocol !== 'http:' || base.username || base.password || base.pathname !== '/') {
    return { estado: 404, error: 'Supabase interno no disponible.' };
  }
  if (base.origin !== entrada.urlInterna) {
    return { estado: 404, error: 'Supabase interno no disponible.' };
  }
  const ruta = `${entrada.prefijo}/${segmentos.join('/')}`;
  const destino = new URL(entrada.urlInterna);
  destino.pathname = `/${ruta}`;
  destino.search = entrada.search;
  if (destino.origin !== entrada.urlInterna) return { estado: 403, error: 'Destino no permitido.' };
  return { estado: 200, ruta, destino: destino.toString() };
}

function encabezadoLimpio(valor: string | null): string | null {
  if (!valor || /[\r\n]/.test(valor)) return null;
  return valor;
}

export async function atenderProxy(request: Request, prefijo: string, segmentos?: string[]): Promise<Response> {
  const url = new URL(request.url);
  const decision = decidirProxy({
    metodo: request.method,
    prefijo,
    segmentos,
    host: request.headers.get('x-forwarded-host') || request.headers.get('host'),
    apikey: request.headers.get('apikey'),
    authorization: request.headers.get('authorization'),
    acceptProfile: request.headers.get('accept-profile'),
    contentProfile: request.headers.get('content-profile'),
    claveAdministrativa: process.env.SUPABASE_SERVICE_ROLE_KEY,
    urlInterna: urlSupabaseInterna(),
    search: url.search,
  });
  if (decision.estado !== 200 || !decision.destino) {
    return Response.json({ error: decision.error ?? 'No permitido.' }, { status: decision.estado });
  }

  let cuerpo: ArrayBuffer | undefined;
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const declarado = Number(request.headers.get('content-length') || '0');
    if (Number.isFinite(declarado) && declarado > MAX_CUERPO) {
      return Response.json({ error: 'El archivo supera el tamaño permitido.' }, { status: 413 });
    }
    cuerpo = await request.arrayBuffer();
    if (cuerpo.byteLength > MAX_CUERPO) {
      return Response.json({ error: 'El archivo supera el tamaño permitido.' }, { status: 413 });
    }
  }

  const headers = new Headers();
  for (const nombre of ['apikey', 'authorization', 'content-type', 'accept', 'prefer', 'range', 'x-client-info']) {
    const valor = encabezadoLimpio(request.headers.get(nombre));
    if (valor) headers.set(nombre, valor);
  }
  const upsert = encabezadoLimpio(request.headers.get('x-upsert'));
  if (upsert === 'true' || upsert === 'false') headers.set('x-upsert', upsert);

  let respuesta: Response;
  try {
    respuesta = await fetch(decision.destino, {
      method: request.method,
      headers,
      body: cuerpo && cuerpo.byteLength > 0 ? cuerpo : undefined,
      redirect: 'manual',
    });
  } catch {
    return Response.json({ error: 'El servicio local no respondió.' }, { status: 502 });
  }

  if (respuesta.status >= 300 && respuesta.status < 400) {
    return Response.json({ error: 'Redirección no permitida.' }, { status: 403 });
  }

  const salida = new Headers();
  salida.set('x-content-type-options', 'nosniff');
  salida.set('cache-control', prefijo === 'storage/v1' ? 'private, max-age=60' : 'no-store');
  for (const nombre of ['content-type', 'content-disposition', 'content-range', 'etag', 'accept-ranges']) {
    const valor = respuesta.headers.get(nombre);
    if (valor && !/[\r\n]/.test(valor)) salida.set(nombre, valor);
  }

  const tipo = respuesta.headers.get('content-type') || '';
  const host = nombrePublico(request);
  const interna = urlSupabaseInterna();
  if (host && interna && tipo.includes('application/json')) {
    const texto = await respuesta.text();
    return new Response(texto.split(interna).join(`https://${host}`), {
      status: respuesta.status,
      headers: salida,
    });
  }

  return new Response(respuesta.body, { status: respuesta.status, headers: salida });
}

function nombrePublico(request: Request): string | null {
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  if (!host) return null;
  const nombre = host.split(',')[0].trim().toLowerCase().split(':')[0];
  return nombre === HOST_LABORATORIO ? HOST_LABORATORIO : null;
}
