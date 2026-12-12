import { exigirLaboratorio } from '@/lib/laboratorio/sesion';

export const runtime = 'nodejs';

export async function PATCH(request: Request, contexto: { params: Promise<{ id: string }> }) {
  const acceso = await exigirLaboratorio();
  if (!acceso.ok) return acceso.respuesta;
  const { id } = await contexto.params;
  const cuerpo = await request.json().catch(() => null) as { ninguna?: unknown; modeloElegidoId?: unknown } | null;
  const ninguna = cuerpo?.ninguna === true;
  const modeloElegidoId = typeof cuerpo?.modeloElegidoId === 'string' ? cuerpo.modeloElegidoId : null;
  if (ninguna === (modeloElegidoId !== null)) {
    return Response.json({ error: 'Confirmá un modelo o indicá que ninguna coincidencia es correcta.' }, { status: 400 });
  }

  const { data, error } = await acceso.supabase
    .from('laboratorio_pruebas')
    .update({
      estado: 'cerrada',
      ninguna,
      modelo_elegido_id: ninguna ? null : modeloElegidoId,
    })
    .eq('id', id)
    .eq('estado', 'pendiente')
    .select('id');
  if (error || !data?.length) {
    return Response.json({ error: 'No se pudo guardar la confirmación.' }, { status: 400 });
  }
  return Response.json({ ok: true });
}
