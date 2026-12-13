const LOOPBACK = new Set(['localhost', '127.0.0.1', '::1']);

export const HOST_LABORATORIO = 'lab.tiendas-stock.com.ar';
export const NOMBRE_COOKIE_SESION = 'sb-tienda-stock-auth';

export function nombreHost(host: string): string {
  const limpio = host.split(',')[0].trim().toLowerCase();
  if (limpio.startsWith('[')) {
    const fin = limpio.indexOf(']');
    return fin === -1 ? limpio : limpio.slice(1, fin);
  }
  const corte = limpio.lastIndexOf(':');
  if (corte > 0 && limpio.indexOf(':') === corte) return limpio.slice(0, corte);
  return limpio;
}

/** El laboratorio y el proxy aceptan esta máquina o el subdominio ya protegido por Access. */
export function hostPermitido(host: string | null | undefined): boolean {
  if (!host) return false;
  const nombre = nombreHost(host);
  return LOOPBACK.has(nombre) || nombre === HOST_LABORATORIO;
}

/** Kong local. Nunca un proyecto remoto ni el nombre público del túnel. */
export function urlSupabaseInterna(env: NodeJS.ProcessEnv = process.env): string | null {
  const cruda = env.SUPABASE_URL_INTERNA || env.NEXT_PUBLIC_SUPABASE_URL;
  if (!cruda) return null;
  try {
    const url = new URL(cruda);
    if (url.protocol !== 'http:' || !LOOPBACK.has(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * En el celular el cliente usa el origen de la página.
 * En esta máquina sigue usando la URL local, para no cambiar el acceso actual.
 */
export function urlSupabaseNavegador(lugar?: { hostname: string; origin: string } | null): string {
  const actual = lugar === undefined
    ? (typeof window !== 'undefined'
      ? { hostname: window.location.hostname, origin: window.location.origin }
      : null)
    : lugar;
  if (actual?.hostname === HOST_LABORATORIO) return actual.origin;
  const publica = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!publica) throw new Error('Falta la URL local de Supabase.');
  return publica;
}

/** Una URL firmada de Kong local se reescribe solo para el subdominio HTTPS del laboratorio. */
export function reescribirUrlFirmada(firmada: string, origen: string | null): string {
  if (!origen) return firmada;
  let pagina: URL;
  let destino: URL;
  try {
    pagina = new URL(origen);
    destino = new URL(firmada);
  } catch {
    return firmada;
  }
  if (pagina.protocol !== 'https:' || pagina.hostname !== HOST_LABORATORIO) return firmada;
  if (destino.protocol !== 'http:' || !LOOPBACK.has(destino.hostname)) return firmada;
  if (!destino.pathname.startsWith('/storage/v1/object/')) return firmada;
  return `${pagina.origin}${destino.pathname}${destino.search}`;
}

export function cookieSegura(proto: string | null | undefined): boolean {
  return proto?.split(',')[0]?.trim() === 'https';
}
