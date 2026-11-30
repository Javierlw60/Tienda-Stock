import { errorDeInventario, sesionDeTienda } from '@/lib/inventario/api';

export async function POST(request: Request) {
  const { supabase, user } = await sesionDeTienda();
  if (!user) return Response.json({ error: 'Sesión inválida' }, { status: 401 });

  const cuerpo = (await request.json().catch(() => null)) as {
    piezaId?: string;
    estado?: 'en_stock' | 'merma';
    motivo?: string;
    clave?: string;
  } | null;
  if (!cuerpo?.piezaId || !cuerpo.clave) {
    return Response.json({ error: 'Falta la clave del ajuste' }, { status: 400 });
  }

  const { error } = await supabase.rpc('ajustar_stock', {
    p_pieza: cuerpo.piezaId,
    p_estado: cuerpo.estado,
    p_motivo: cuerpo.motivo ?? '',
    p_clave: cuerpo.clave,
  });
  if (error) return Response.json({ error: errorDeInventario(error, 'No se pudo registrar el ajuste') }, { status: 400 });
  return Response.json({ ok: true });
}
