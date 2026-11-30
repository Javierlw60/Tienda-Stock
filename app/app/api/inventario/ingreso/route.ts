import { randomUUID } from 'node:crypto';
import { errorDeInventario, sesionDeTienda } from '@/lib/inventario/api';
import { borrarDerivadas, limpiarHuerfanas, subirDerivadas } from '@/lib/inventario/fotos';
import { optimizarFoto } from '@/lib/inventario/imagen';

export const runtime = 'nodejs';

function texto(valor: FormDataEntryValue | null) {
  return typeof valor === 'string' ? valor.trim() : '';
}

export async function POST(request: Request) {
  const { supabase, user, tenantId } = await sesionDeTienda();
  if (!user || !tenantId) return Response.json({ error: 'Sesión inválida' }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: 'No se pudo leer el ingreso' }, { status: 400 });
  }

  const claveTexto = texto(form.get('clave'));
  const clave = /^[0-9a-f-]{36}$/i.test(claveTexto) ? claveTexto : null;
  if (!clave) return Response.json({ error: 'Falta la clave del ingreso' }, { status: 400 });

  const { data: previo } = await supabase
    .from('ingresos')
    .select('codigos, modelo_id, variante_id, piezas')
    .eq('clave', clave)
    .maybeSingle();
  if (previo) {
    return Response.json({
      codigos: previo.codigos,
      modeloId: previo.modelo_id,
      varianteId: previo.variante_id,
      piezaIds: previo.piezas,
      repetido: true,
    });
  }

  const archivo = form.get('foto');
  if (!(archivo instanceof File) || archivo.size === 0) {
    return Response.json({ error: 'Falta la foto de la prenda' }, { status: 400 });
  }

  const modeloId = texto(form.get('modeloId'));
  const fotoId = randomUUID();
  let rutas: { ruta: string; rutaMini: string } | null = null;

  try {
    const optimizada = await optimizarFoto(Buffer.from(await archivo.arrayBuffer()));
    rutas = await subirDerivadas(supabase, tenantId, fotoId, optimizada.ficha, optimizada.mini);
    const { data, error } = await supabase.rpc('ingresar_mercaderia', {
      p_clave: clave,
      p_modelo_id: modeloId || null,
      p_nombre: texto(form.get('nombre')),
      p_categoria: texto(form.get('categoria')),
      p_marca: texto(form.get('marca')),
      p_descripcion: texto(form.get('descripcion')),
      p_talle: texto(form.get('talle')),
      p_color: texto(form.get('color')),
      p_cantidad: Number(texto(form.get('cantidad'))),
      p_precio_compra: Number(texto(form.get('costo')).replace(',', '.')),
      p_notas: texto(form.get('notas')),
      p_ruta: rutas.ruta,
      p_ruta_mini: rutas.rutaMini,
      p_ancho: optimizada.ancho,
      p_alto: optimizada.alto,
      p_bytes: optimizada.bytes,
    });
    if (error) {
      await borrarDerivadas(supabase, rutas.ruta, rutas.rutaMini);
      return Response.json({ error: errorDeInventario(error, 'No se pudo ingresar la prenda') }, { status: 400 });
    }
    await limpiarHuerfanas(supabase, tenantId).catch(() => undefined);
    return Response.json(data);
  } catch (error) {
    if (rutas) await borrarDerivadas(supabase, rutas.ruta, rutas.rutaMini);
    const message = error instanceof Error ? error.message : 'No se pudo ingresar la prenda';
    return Response.json({ error: errorDeInventario({ message }, 'No se pudo ingresar la prenda') }, { status: 400 });
  }
}
