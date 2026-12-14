import { createAdminClient } from '@/lib/supabase/server';

const FOTO = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/(ficha|mini)\.webp$/;
const LOGO = /^[0-9a-f-]{36}\/vidriera\/logo\.webp$/;

export function respuestaVacia() {
  return new Response('No disponible', { status: 404, headers: { 'cache-control': 'no-store' } });
}

export async function responderImagenPublica(ruta: string | null, tipo: 'foto' | 'logo') {
  const esperada = tipo === 'logo' ? LOGO : FOTO;
  if (!ruta || !esperada.test(ruta)) return respuestaVacia();

  let archivo;
  try {
    const admin = createAdminClient();
    archivo = await admin.storage.from('prendas').download(ruta);
  } catch {
    return respuestaVacia();
  }
  if (archivo.error || !archivo.data) return respuestaVacia();

  const bytes = Buffer.from(await archivo.data.arrayBuffer());
  return new Response(bytes, {
    headers: {
      'content-type': 'image/webp',
      'content-length': String(bytes.length),
      'cache-control': 'private, max-age=120',
      'x-content-type-options': 'nosniff',
    },
  });
}
