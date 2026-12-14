import { createClient } from '@/lib/supabase/server';
import { responderImagenPublica, respuestaVacia } from '@/lib/vidriera/archivo';

export const dynamic = 'force-dynamic';

const ID = /^[0-9a-f-]{36}$/i;

export async function GET(request: Request, contexto: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await contexto.params;
  if (!ID.test(id)) return respuestaVacia();
  const mini = new URL(request.url).searchParams.get('tamano') === 'mini';
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('vidriera_archivo', { p_slug: slug, p_foto: id, p_mini: mini });
  if (error || typeof data !== 'string') return respuestaVacia();
  return responderImagenPublica(data, 'foto');
}
