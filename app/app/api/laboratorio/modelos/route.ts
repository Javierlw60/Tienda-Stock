import { exigirLaboratorio } from '@/lib/laboratorio/sesion';
import { esConjunto, esPresencia } from '@/lib/laboratorio/tipos';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const acceso = await exigirLaboratorio();
  if (!acceso.ok) return acceso.respuesta;

  const cuerpo = await request.json().catch(() => null) as {
    nombre?: unknown;
    conjunto?: unknown;
    presencia?: unknown;
    nota?: unknown;
  } | null;
  const nombre = typeof cuerpo?.nombre === 'string' ? cuerpo.nombre.trim() : '';
  const nota = typeof cuerpo?.nota === 'string' ? cuerpo.nota.trim() : '';
  if (nombre.length < 1 || nombre.length > 80) {
    return Response.json({ error: 'El modelo necesita un nombre de hasta 80 caracteres.' }, { status: 400 });
  }
  if (!esConjunto(cuerpo?.conjunto) || !esPresencia(cuerpo?.presencia)) {
    return Response.json({ error: 'Elegí el conjunto y si la prenda entra al catálogo.' }, { status: 400 });
  }
  if (nota.length > 200) {
    return Response.json({ error: 'La nota supera los 200 caracteres.' }, { status: 400 });
  }

  const { data, error } = await acceso.supabase
    .from('laboratorio_modelos')
    .insert({
      tenant_id: acceso.tenantId,
      nombre,
      conjunto: cuerpo.conjunto,
      presencia: cuerpo.presencia,
      nota,
    })
    .select('id')
    .single();

  if (error) {
    const limite = error.message.includes('30 modelos');
    return Response.json(
      { error: limite ? 'Este comercio ya tiene 30 modelos de prueba.' : 'No se pudo registrar el modelo.' },
      { status: limite ? 400 : 500 },
    );
  }
  return Response.json({ id: data.id });
}
