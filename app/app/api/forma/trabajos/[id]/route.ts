import { sesionDeTienda } from '@/lib/inventario/api';
import { formaHabilitada } from '@/lib/forma/acceso';
import { cancelarTrabajo, leerTrabajo } from '@/lib/forma/activos';

export const runtime = 'nodejs';

const sinCache = { 'Cache-Control': 'no-store' };

async function autorizado() {
  const sesion = await sesionDeTienda();
  if (!sesion.user || !sesion.tenantId) return { sesion, respuesta: Response.json({ error: 'Sesión inválida' }, { status: 401, headers: sinCache }) };
  if (!formaHabilitada(sesion.tenantId) || sesion.rol !== 'dueno') {
    return { sesion, respuesta: Response.json({ error: 'Forma no está habilitada' }, { status: 404, headers: sinCache }) };
  }
  return { sesion, respuesta: null };
}

export async function GET(_request: Request, contexto: { params: Promise<{ id: string }> }) {
  const acceso = await autorizado();
  if (acceso.respuesta) return acceso.respuesta;
  const { id } = await contexto.params;
  const trabajo = await leerTrabajo(acceso.sesion.supabase, id);
  if (!trabajo) return Response.json({ error: 'El trabajo no pertenece a este comercio' }, { status: 404, headers: sinCache });
  return Response.json(trabajo, { headers: sinCache });
}

export async function DELETE(_request: Request, contexto: { params: Promise<{ id: string }> }) {
  const acceso = await autorizado();
  if (acceso.respuesta) return acceso.respuesta;
  const { id } = await contexto.params;
  await cancelarTrabajo(acceso.sesion.supabase, id);
  return Response.json({ cancelado: true }, { headers: sinCache });
}
