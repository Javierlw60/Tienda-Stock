import { exigirLaboratorio } from '@/lib/laboratorio/sesion';
import { esConjunto, esPresencia } from '@/lib/laboratorio/tipos';

export const runtime = 'nodejs';

type Contexto = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, contexto: Contexto) {
  const acceso = await exigirLaboratorio();
  if (!acceso.ok) return acceso.respuesta;
  const { id } = await contexto.params;
  const cuerpo = await request.json().catch(() => null) as { conjunto?: unknown; presencia?: unknown; nota?: unknown } | null;
  if (!esConjunto(cuerpo?.conjunto) || !esPresencia(cuerpo?.presencia)) {
    return Response.json({ error: 'Elegí el conjunto y la presencia en el catálogo.' }, { status: 400 });
  }
  const nota = typeof cuerpo.nota === 'string' ? cuerpo.nota.trim() : '';
  const { error } = await acceso.supabase
    .from('laboratorio_modelos')
    .update({ conjunto: cuerpo.conjunto, presencia: cuerpo.presencia, nota })
    .eq('id', id);
  if (error) return Response.json({ error: 'No se pudo actualizar el modelo.' }, { status: 500 });
  return Response.json({ ok: true });
}

export async function DELETE(_request: Request, contexto: Contexto) {
  const acceso = await exigirLaboratorio();
  if (!acceso.ok) return acceso.respuesta;
  const { id } = await contexto.params;

  const { data: fotos } = await acceso.supabase
    .from('laboratorio_fotos')
    .select('ruta')
    .eq('modelo_id', id);
  const rutas = (fotos ?? []).map((foto) => foto.ruta).filter((ruta): ruta is string => typeof ruta === 'string');
  if (rutas.length > 0) {
    await acceso.supabase.storage.from('laboratorio-visual').remove(rutas);
  }
  const { error } = await acceso.supabase.from('laboratorio_modelos').delete().eq('id', id);
  if (error) return Response.json({ error: 'No se pudo borrar el modelo de prueba.' }, { status: 500 });
  return Response.json({ ok: true });
}
