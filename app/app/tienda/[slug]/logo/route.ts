import { createClient } from '@/lib/supabase/server';
import { responderImagenPublica, respuestaVacia } from '@/lib/vidriera/archivo';

export const dynamic = 'force-dynamic';

export async function GET(_request: Request, contexto: { params: Promise<{ slug: string }> }) {
  const { slug } = await contexto.params;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('vidriera_logo', { p_slug: slug });
  if (error || typeof data !== 'string') return respuestaVacia();
  return responderImagenPublica(data, 'logo');
}
