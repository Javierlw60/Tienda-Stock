import { exigirLaboratorio } from '@/lib/laboratorio/sesion';
import { rutaPerteneceAlComercio } from '@/lib/laboratorio/rutas';

export const runtime = 'nodejs';

export async function GET(_request: Request, contexto: { params: Promise<{ id: string }> }) {
  const acceso = await exigirLaboratorio();
  if (!acceso.ok) return acceso.respuesta;
  const { id } = await contexto.params;

  const { data: foto } = await acceso.supabase
    .from('laboratorio_fotos')
    .select('ruta')
    .eq('id', id)
    .maybeSingle();
  if (!foto || !rutaPerteneceAlComercio(foto.ruta, acceso.tenantId)) {
    return Response.json({ error: 'No hay una fotografía de prueba con ese identificador.' }, { status: 404 });
  }

  const descarga = await acceso.supabase.storage.from('laboratorio-visual').download(foto.ruta);
  if (descarga.error || !descarga.data) {
    return Response.json({ error: 'No se pudo leer la fotografía.' }, { status: 404 });
  }

  const bytes = Buffer.from(await descarga.data.arrayBuffer());
  return new Response(bytes, {
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'private, no-store',
    },
  });
}
