import { sesionDeTienda } from '@/lib/inventario/api';
import { formaHabilitada } from '@/lib/forma/acceso';
import { guardarRevision } from '@/lib/forma/activos';

export const runtime = 'nodejs';

const sinCache = { 'Cache-Control': 'no-store' };

function texto(valor: FormDataEntryValue | null) {
  return typeof valor === 'string' ? valor.trim() : '';
}

export async function PUT(request: Request, contexto: { params: Promise<{ id: string }> }) {
  const { supabase, user, tenantId, rol } = await sesionDeTienda();
  if (!user || !tenantId) return Response.json({ error: 'Sesión inválida' }, { status: 401, headers: sinCache });
  if (!formaHabilitada(tenantId) || rol !== 'dueno') {
    return Response.json({ error: 'Forma no está habilitada' }, { status: 404, headers: sinCache });
  }
  const { id } = await contexto.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return Response.json({ error: 'La fotografía no pertenece a este comercio' }, { status: 404, headers: sinCache });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: 'No se pudo leer la edición' }, { status: 400, headers: sinCache });
  }
  const fondo = texto(form.get('fondo'));
  const giro = Number(texto(form.get('giro')));
  const margen = Number(texto(form.get('margen')));
  const ancho = Number(texto(form.get('ancho')));
  const alto = Number(texto(form.get('alto')));
  const centrado = texto(form.get('centrado')) === '1';
  const archivo = form.get('mascara');
  const mascara = archivo instanceof File && archivo.size > 0 ? Buffer.from(await archivo.arrayBuffer()) : null;
  if (!Number.isInteger(giro) || !Number.isInteger(margen) || !Number.isInteger(ancho) || !Number.isInteger(alto)) {
    return Response.json({ error: 'La edición no es válida' }, { status: 400, headers: sinCache });
  }
  if (mascara && mascara.byteLength > 8 * 1024 * 1024) {
    return Response.json({ error: 'La máscara supera el tamaño admitido' }, { status: 400, headers: sinCache });
  }

  try {
    const guardada = await guardarRevision(supabase, tenantId, id, request.headers.get('if-match') ?? '', {
      fondo,
      giro,
      centrado,
      margen,
      ancho,
      alto,
      mascara,
    });
    return new Response(new Uint8Array(guardada.vista), {
      headers: {
        ...sinCache,
        'Content-Type': 'image/webp',
        'X-Revision-Id': guardada.revisionId,
        'X-Revision-Numero': String(guardada.numero),
      },
    });
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'No se pudo guardar la edición';
    const conflicto = mensaje.includes('cambió');
    return Response.json({ error: mensaje }, { status: conflicto ? 409 : 400, headers: sinCache });
  }
}
