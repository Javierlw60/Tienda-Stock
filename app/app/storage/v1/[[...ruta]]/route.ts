import { atenderProxy } from '@/lib/supabase/proxy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function atender(request: Request, contexto: { params: Promise<{ ruta?: string[] }> }) {
  const { ruta } = await contexto.params;
  return atenderProxy(request, 'storage/v1', ruta);
}

export const GET = atender;
export const POST = atender;
export const PUT = atender;
export const PATCH = atender;
export const DELETE = atender;
export const HEAD = atender;
