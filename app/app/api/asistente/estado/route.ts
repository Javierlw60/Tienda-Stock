import sharp from 'sharp';
import { sesionDeTienda } from '@/lib/inventario/api';
import { asistenteHabilitado } from '@/lib/asistente/acceso';

export const runtime = 'nodejs';

export async function GET() {
  const { user, tenantId } = await sesionDeTienda();
  if (!user || !tenantId) return Response.json({ listo: false }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  if (!asistenteHabilitado(tenantId)) return Response.json({ listo: false }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  sharp.cache(false);
  const puerto = process.env.ASISTENTE_PUERTO || '18768';
  try {
    const worker = await fetch(`http://127.0.0.1:${puerto}/estado`, { cache: 'no-store', signal: AbortSignal.timeout(800) });
    const cuerpo = (await worker.json().catch(() => null)) as { listo?: boolean } | null;
    return Response.json({ listo: Boolean(worker.ok && cuerpo?.listo) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ listo: false }, { headers: { 'Cache-Control': 'no-store' } });
  }
}
