import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const RUTA = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/mini\.webp$/;

export async function GET(request: Request) {
  const ruta = new URL(request.url).searchParams.get('ruta') ?? '';
  if (!RUTA.test(ruta)) return new NextResponse(null, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 401 });

  const { data: perfil } = await supabase.from('users').select('tenant_id').eq('id', user.id).maybeSingle();
  if (!perfil?.tenant_id || !ruta.startsWith(`${perfil.tenant_id}/`)) {
    return new NextResponse(null, { status: 404 });
  }

  const { data, error } = await supabase.storage.from('prendas').download(ruta);
  if (error || !data) return new NextResponse(null, { status: 404 });

  return new NextResponse(await data.arrayBuffer(), {
    headers: {
      'content-type': 'image/webp',
      'cache-control': 'private, max-age=3600',
    },
  });
}
