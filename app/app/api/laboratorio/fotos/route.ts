import { procesarFotoLaboratorio } from '@/lib/laboratorio/procesar';
import { rutaFotoLaboratorio } from '@/lib/laboratorio/rutas';
import { exigirLaboratorio } from '@/lib/laboratorio/sesion';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const acceso = await exigirLaboratorio();
  if (!acceso.ok) return acceso.respuesta;

  const formulario = await request.formData().catch(() => null);
  const modeloId = formulario?.get('modeloId');
  const archivo = formulario?.get('archivo');
  if (typeof modeloId !== 'string' || !(archivo instanceof File)) {
    return Response.json({ error: 'Elegí un modelo y una fotografía.' }, { status: 400 });
  }

  const { data: modelo } = await acceso.supabase
    .from('laboratorio_modelos')
    .select('id')
    .eq('id', modeloId)
    .maybeSingle();
  if (!modelo) return Response.json({ error: 'Ese modelo no está en el laboratorio de este comercio.' }, { status: 404 });

  const buffer = Buffer.from(await archivo.arrayBuffer());
  const procesada = await procesarFotoLaboratorio(buffer);
  if (!procesada.ok) return Response.json({ error: procesada.detalle }, { status: 400 });

  const fotoId = crypto.randomUUID();
  let ruta: string;
  try {
    ruta = rutaFotoLaboratorio(acceso.tenantId, fotoId);
  } catch {
    return Response.json({ error: 'No se pudo nombrar la foto.' }, { status: 500 });
  }

  const subida = await acceso.supabase.storage
    .from('laboratorio-visual')
    .upload(ruta, procesada.valor.webp, { contentType: 'image/webp', upsert: false });
  if (subida.error) {
    return Response.json({ error: 'No se pudo guardar la fotografía de prueba.' }, { status: 500 });
  }

  const { error } = await acceso.supabase.from('laboratorio_fotos').insert({
    id: fotoId,
    tenant_id: acceso.tenantId,
    modelo_id: modeloId,
    ruta,
    ancho: procesada.valor.ancho,
    alto: procesada.valor.alto,
    bytes: procesada.valor.webp.byteLength,
    descriptor: procesada.valor.serializado,
    formato: procesada.valor.serializado.formato,
    extractor: procesada.valor.serializado.extractor,
    ms_decodificacion: procesada.valor.msDecodificacion,
    ms_extraccion: procesada.valor.msExtraccion,
  });

  if (error) {
    await acceso.supabase.storage.from('laboratorio-visual').remove([ruta]);
    const limite = error.message.includes('6 fotografías');
    return Response.json(
      { error: limite ? 'Ese modelo ya tiene 6 fotografías.' : 'No se pudo registrar la fotografía.' },
      { status: limite ? 400 : 500 },
    );
  }

  return Response.json({
    id: fotoId,
    tiempos: {
      decodificacionMs: procesada.valor.msDecodificacion,
      extraccionMs: procesada.valor.msExtraccion,
    },
  });
}
