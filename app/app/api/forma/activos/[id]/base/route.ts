import { sesionDeTienda } from '@/lib/inventario/api';
import { formaHabilitada } from '@/lib/forma/acceso';
import { leerBase } from '@/lib/forma/activos';

export const runtime = 'nodejs';

const sinCache = { 'Cache-Control': 'no-store' };

export async function GET(_request: Request, contexto: { params: Promise<{ id: string }> }) {
  const { supabase, user, tenantId, rol } = await sesionDeTienda();
  if (!user || !tenantId) return Response.json({ error: 'Sesión inválida' }, { status: 401, headers: sinCache });
  if (!formaHabilitada(tenantId) || rol !== 'dueno') {
    return Response.json({ error: 'Forma no está habilitada' }, { status: 404, headers: sinCache });
  }
  const { id } = await contexto.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return Response.json({ error: 'La fotografía no pertenece a este comercio' }, { status: 404, headers: sinCache });
  }
  try {
    const png = await leerBase(supabase, tenantId, id);
    return new Response(new Uint8Array(png), { headers: { ...sinCache, 'Content-Type': 'image/png' } });
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'No se pudo preparar la fotografía';
    return Response.json({ error: mensaje }, { status: 400, headers: sinCache });
  }
}
