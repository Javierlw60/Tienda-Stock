// Cliente Supabase — navegador (anon key, RLS protege los datos)
import { createBrowserClient } from '@supabase/ssr';
import { NOMBRE_COOKIE_SESION, urlSupabaseNavegador } from '@/lib/acceso-movil';

export function createClient() {
  const seguro = typeof window !== 'undefined' && window.location.protocol === 'https:';
  return createBrowserClient(
    urlSupabaseNavegador(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: {
        name: NOMBRE_COOKIE_SESION,
        path: '/',
        sameSite: 'lax',
        secure: seguro,
      },
    },
  );
}
