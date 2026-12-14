// Middleware de sesión — refresca tokens y protege rutas privadas
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { NOMBRE_COOKIE_SESION, cookieSegura, hostPermitido, urlSupabaseInterna } from '@/lib/acceso-movil';

const RUTAS_PRIVADAS = ['/app', '/onboarding'];
const RUTAS_PUBLICAS = ['/login', '/registro'];
const SOLO_DUENO = ['/app/empleados', '/app/configuracion', '/app/reportes', '/app/vidriera'];

function redirigir(_request: NextRequest, origen: NextResponse, pathname: string, search = '') {
  const ruta = `${pathname}${search}`;
  const destino = new NextResponse(
    `<!doctype html><meta http-equiv="refresh" content="0;url=${ruta}"><script>location.replace(${JSON.stringify(ruta)})</script>`,
    { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }
  );
  origen.cookies.getAll().forEach((cookie) => destino.cookies.set(cookie));
  return destino;
}

export async function middleware(request: NextRequest) {
  const url = urlSupabaseInterna();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    return new NextResponse('Supabase interno no disponible.', { status: 503 });
  }

  let response = NextResponse.next({ request });
  const proto = request.headers.get('x-forwarded-proto');
  const asegurar = (options: CookieOptions): CookieOptions =>
    cookieSegura(proto) ? { ...options, secure: true, sameSite: 'lax' } : options;

  const supabase = createServerClient(url, anon, {
    cookieOptions: {
      name: NOMBRE_COOKIE_SESION,
      path: '/',
      sameSite: 'lax',
      secure: cookieSegura(proto),
    },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, asegurar(options))
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  if (pathname.startsWith('/app/laboratorio') || pathname.startsWith('/api/laboratorio')) {
    const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
    if (!hostPermitido(host)) return new NextResponse('No encontrado', { status: 404 });
  }
  const esPrivada = RUTAS_PRIVADAS.some((ruta) => pathname.startsWith(ruta));
  const esPublica = RUTAS_PUBLICAS.some((ruta) => pathname.startsWith(ruta));

  if (!user) {
    if (esPrivada) return redirigir(request, response, '/login');
    return response;
  }

  const { data: perfil } = await supabase
    .from('users')
    .select('rol, activo, tenants(onboarding_completo)')
    .eq('id', user.id)
    .single();

  if (perfil && perfil.activo === false) {
    await supabase.auth.signOut();
    return redirigir(request, response, '/login', '?aviso=inactivo');
  }

  const onboarding = (
    perfil?.tenants as { onboarding_completo?: boolean } | { onboarding_completo?: boolean }[] | null
  );
  const completo = Array.isArray(onboarding)
    ? onboarding[0]?.onboarding_completo !== false
    : onboarding?.onboarding_completo !== false;
  const esDueno = perfil?.rol === 'dueno';

  if (!perfil && esPrivada && !pathname.startsWith('/onboarding')) {
    return redirigir(request, response, '/onboarding');
  }

  if (perfil && !esDueno && pathname.startsWith('/onboarding')) {
    return redirigir(request, response, '/app');
  }

  if (esDueno && completo === false && pathname.startsWith('/app')) {
    return redirigir(request, response, '/onboarding');
  }

  if (perfil && !esDueno && SOLO_DUENO.some((ruta) => pathname.startsWith(ruta))) {
    return redirigir(request, response, '/app');
  }

  if (esPublica) {
    return redirigir(request, response, esDueno && completo === false ? '/onboarding' : '/app');
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|auth/v1|rest/v1|storage/v1|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)'],
};
