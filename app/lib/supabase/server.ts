// Cliente Supabase — servidor (cookies de sesión; RLS protege los datos)
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { type NextRequest, type NextResponse } from 'next/server';
import { cookies, headers } from 'next/headers';
import { NOMBRE_COOKIE_SESION, cookieSegura, urlSupabaseInterna } from '@/lib/acceso-movil';

function urlInterna() {
  const url = urlSupabaseInterna();
  if (!url) throw new Error('Supabase interno no disponible.');
  return url;
}

function opcionesCookie(proto: string | null | undefined) {
  return {
    name: NOMBRE_COOKIE_SESION,
    path: '/',
    sameSite: 'lax' as const,
    secure: cookieSegura(proto),
  };
}

function conSeguro(options: CookieOptions, proto: string | null | undefined): CookieOptions {
  return cookieSegura(proto) ? { ...options, secure: true, sameSite: 'lax' } : options;
}

export function createClientOnResponse(request: NextRequest, response: NextResponse) {
  const proto = request.headers.get('x-forwarded-proto');
  return createServerClient(
    urlInterna(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: opcionesCookie(proto),
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, conSeguro(options, proto))
          );
        },
      },
    }
  );
}

export async function createClient() {
  const cookieStore = await cookies();
  const encabezados = await headers();
  const proto = encabezados.get('x-forwarded-proto');
  return createServerClient(
    urlInterna(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: opcionesCookie(proto),
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, conSeguro(options, proto))
            );
          } catch {
            // Server Components no pueden setear cookies; lo hace el middleware.
          }
        },
      },
    }
  );
}

// Cliente admin (service role) — SOLO para route handlers de registro/alta.
// Nunca se expone al navegador. Respeta el aislamiento por tenant.
import { createClient as createSupabaseClient } from '@supabase/supabase-js';

export function createAdminClient() {
  return createSupabaseClient(
    urlInterna(),
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } }
  );
}
