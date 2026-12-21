import { sesionDeTienda } from '@/lib/inventario/api';
import { asistenteHabilitado } from '@/lib/asistente/acceso';

export const runtime = 'nodejs';

const ESTADOS = new Set(['inicializando', 'disponible', 'ocupado', 'no_disponible']);

export async function GET() {
  const { user, tenantId } = await sesionDeTienda();
  if (!user || !tenantId) {
    return Response.json({ estado: 'no_disponible', listo: false }, { status: 401, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!asistenteHabilitado(tenantId)) {
    return Response.json({ estado: 'no_disponible', listo: false }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  const puerto = process.env.ASISTENTE_PUERTO || '18768';
  try {
    const worker = await fetch(`http://127.0.0.1:${puerto}/estado`, { cache: 'no-store', signal: AbortSignal.timeout(800) });
    const cuerpo = (await worker.json().catch(() => null)) as { estado?: string } | null;
    const estado = cuerpo?.estado && ESTADOS.has(cuerpo.estado) ? cuerpo.estado : 'no_disponible';
    return Response.json({ estado, listo: estado === 'disponible' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ estado: 'no_disponible', listo: false }, { headers: { 'Cache-Control': 'no-store' } });
  }
}
