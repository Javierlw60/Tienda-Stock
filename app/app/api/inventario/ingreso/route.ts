import { randomUUID } from 'node:crypto';
import { errorDeInventario, sesionDeTienda } from '@/lib/inventario/api';
import { borrarDerivadas, limpiarHuerfanas, subirDerivadas } from '@/lib/inventario/fotos';
import { derivarBuffer, optimizarFoto } from '@/lib/inventario/imagen';
import { formaHabilitada } from '@/lib/forma/acceso';
import { componerRevision, limpiarBorradores } from '@/lib/forma/activos';

export const runtime = 'nodejs';

function texto(valor: FormDataEntryValue | null) {
  return typeof valor === 'string' ? valor.trim() : '';
}

type Cliente = Awaited<ReturnType<typeof sesionDeTienda>>['supabase'];

function quiereVidriera(form: FormData) {
  return texto(form.get('publicar')) === '1';
}

async function aplicarVidriera(supabase: Cliente, data: unknown, ruta: string, mostrar: boolean) {
  const modeloId = data && typeof data === 'object' && 'modeloId' in data ? String((data as { modeloId?: unknown }).modeloId ?? '') : '';
  if (!/^[0-9a-f-]{36}$/i.test(modeloId) || !ruta) {
    return { aplicado: false, motivo: 'Falta la fotografía de esta prenda. Quedó solo en stock.' };
  }
  const { data: resultado, error } = await supabase.rpc('preparar_vidriera_del_ingreso', {
    p_modelo: modeloId,
    p_ruta: ruta,
    p_mostrar: mostrar,
  });
  if (error || !resultado || typeof resultado !== 'object') {
    return { aplicado: false, motivo: 'La prenda quedó en stock. No se pudo preparar la vidriera.' };
  }
  return resultado as { aplicado?: boolean; publicacion?: string; motivo?: string };
}

async function confirmarEdicion(supabase: Cliente, tenantId: string, clave: string, activoId: string, revisionId: string, form: FormData) {
  const fotoId = randomUUID();
  let rutas: { ruta: string; rutaMini: string } | null = null;
  try {
    const compuesto = await componerRevision(supabase, tenantId, activoId, revisionId);
    const optimizada = await derivarBuffer(compuesto);
    rutas = await subirDerivadas(supabase, tenantId, fotoId, optimizada.ficha, optimizada.mini);
    const { data, error } = await supabase.rpc('ingresar_mercaderia', {
      p_clave: clave,
      p_modelo_id: texto(form.get('modeloId')) || null,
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
    const { data: fotoConfirmada, error: vinculo } = await supabase.rpc('forma_vincular_foto', {
      p_ruta: rutas.ruta,
      p_revision: revisionId,
      p_publicar: texto(form.get('publicar')) === '1',
      p_clave: clave,
    });
    if (vinculo) {
      return Response.json({ error: errorDeInventario(vinculo, 'La prenda ingresó, pero la edición no quedó confirmada') }, { status: 400 });
    }
    const vidriera = await aplicarVidriera(supabase, data, rutas.ruta, quiereVidriera(form));
    await limpiarHuerfanas(supabase, tenantId).catch(() => undefined);
    await limpiarBorradores(supabase, tenantId).catch(() => undefined);
    return Response.json({ ...(data as object), revisionId, fotoId: fotoConfirmada, vidriera });
  } catch (error) {
    if (rutas) await borrarDerivadas(supabase, rutas.ruta, rutas.rutaMini);
    const message = error instanceof Error ? error.message : 'No se pudo ingresar la prenda';
    return Response.json({ error: errorDeInventario({ message }, 'No se pudo ingresar la prenda') }, { status: 400 });
  }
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

  const revisionId = texto(form.get('revisionId'));
  const activoId = texto(form.get('activoId'));
  const edicion = Boolean(revisionId || activoId);
  const identificador = /^[0-9a-f-]{36}$/i;

  const { data: previo } = await supabase
    .from('ingresos')
    .select('codigos, modelo_id, variante_id, piezas')
    .eq('clave', clave)
    .maybeSingle();
  if (previo) {
    const respuesta = {
      codigos: previo.codigos,
      modeloId: previo.modelo_id,
      varianteId: previo.variante_id,
      piezaIds: previo.piezas,
      repetido: true,
    };
    if (!edicion) return Response.json(respuesta);
    const { data: recibo } = await supabase.from('forma_comprobantes').select('revision_id').eq('clave', clave).maybeSingle();
    if (!recibo) return Response.json(respuesta);
    if (recibo.revision_id !== revisionId) {
      return Response.json({ error: 'Esta clave ya se usó para otro ingreso' }, { status: 409 });
    }
    return Response.json({ ...respuesta, revisionId });
  }

  if (edicion) {
    if (!formaHabilitada(tenantId)) return Response.json({ error: 'Forma no está habilitada' }, { status: 404 });
    if (!identificador.test(activoId) || !identificador.test(revisionId)) {
      return Response.json({ error: 'La revisión no está disponible para este comercio' }, { status: 400 });
    }
    return confirmarEdicion(supabase, tenantId, clave, activoId, revisionId, form);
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
    const vidriera = await aplicarVidriera(supabase, data, rutas.ruta, quiereVidriera(form));
    await limpiarHuerfanas(supabase, tenantId).catch(() => undefined);
    return Response.json({ ...(data as object), vidriera });
  } catch (error) {
    if (rutas) await borrarDerivadas(supabase, rutas.ruta, rutas.rutaMini);
    const message = error instanceof Error ? error.message : 'No se pudo ingresar la prenda';
    return Response.json({ error: errorDeInventario({ message }, 'No se pudo ingresar la prenda') }, { status: 400 });
  }
}
