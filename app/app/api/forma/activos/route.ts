import { sesionDeTienda } from '@/lib/inventario/api';
import { formaHabilitada } from '@/lib/forma/acceso';
import { guardarOriginal } from '@/lib/forma/activos';

export const runtime = 'nodejs';

const sinCache = { 'Cache-Control': 'no-store' };

function texto(valor: FormDataEntryValue | null) {
  return typeof valor === 'string' ? valor.trim() : '';
}

export async function POST(request: Request) {
  const { supabase, user, tenantId, rol } = await sesionDeTienda();
  if (!user || !tenantId) return Response.json({ error: 'Sesión inválida' }, { status: 401, headers: sinCache });
  if (!formaHabilitada(tenantId) || rol !== 'dueno') {
    return Response.json({ error: 'Forma no está habilitada' }, { status: 404, headers: sinCache });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: 'No se pudo leer la fotografía' }, { status: 400, headers: sinCache });
  }
  const clave = texto(form.get('clave'));
  const archivo = form.get('archivo');
  if (!/^[0-9a-f-]{36}$/i.test(clave) || !(archivo instanceof File)) {
    return Response.json({ error: 'Falta la fotografía' }, { status: 400, headers: sinCache });
  }
  try {
    const guardado = await guardarOriginal(supabase, tenantId, user.id, clave, Buffer.from(await archivo.arrayBuffer()));
    return Response.json(guardado, { headers: sinCache });
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'No se pudo reservar la fotografía';
    return Response.json({ error: mensaje }, { status: 400, headers: sinCache });
  }
}
