import { errorDeInventario, sesionDeTienda } from '@/lib/inventario/api';

export async function POST(request: Request) {
  const { supabase, user } = await sesionDeTienda();
  if (!user) return Response.json({ error: 'Sesión inválida' }, { status: 401 });

  const cuerpo = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!cuerpo || typeof cuerpo.piezaId !== 'string') {
    return Response.json({ error: 'La prenda no es de esta tienda' }, { status: 400 });
  }

  const { error } = await supabase.rpc('editar_prenda', {
    p_pieza: cuerpo.piezaId,
    p_nombre: cuerpo.nombre ?? '',
    p_categoria: cuerpo.categoria ?? '',
    p_marca: cuerpo.marca ?? '',
    p_descripcion: cuerpo.descripcion ?? '',
    p_talle: cuerpo.talle ?? '',
    p_color: cuerpo.color ?? '',
    p_notas: cuerpo.notas ?? '',
    p_precio_compra: cuerpo.costo === '' || cuerpo.costo === null || cuerpo.costo === undefined ? null : Number(cuerpo.costo),
    p_llave: Boolean(cuerpo.llave),
    p_coeficiente: cuerpo.coeficiente === '' || cuerpo.coeficiente === null || cuerpo.coeficiente === undefined ? null : Number(cuerpo.coeficiente),
    p_oculto: Boolean(cuerpo.oculto),
    p_destacado: Boolean(cuerpo.destacado),
    p_reposicion: typeof cuerpo.reposicion === 'string' && cuerpo.reposicion ? cuerpo.reposicion : null,
    p_publicacion: cuerpo.publicacion ?? null,
  });
  if (error) return Response.json({ error: errorDeInventario(error, 'No se pudo guardar la ficha') }, { status: 400 });
  return Response.json({ ok: true });
}
