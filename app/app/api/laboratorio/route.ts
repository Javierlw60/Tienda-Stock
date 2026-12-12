import { leerLaboratorio } from '@/lib/laboratorio/catalogo';
import { exigirLaboratorio } from '@/lib/laboratorio/sesion';

export const runtime = 'nodejs';

export async function GET() {
  const acceso = await exigirLaboratorio();
  if (!acceso.ok) return acceso.respuesta;
  const laboratorio = await leerLaboratorio(acceso.supabase);
  if (!laboratorio.ok) {
    return Response.json(
      { error: laboratorio.faltaEsquema
        ? 'Falta aplicar la migración 0007 en el laboratorio local.'
        : 'No se pudo leer el laboratorio.' },
      { status: laboratorio.faltaEsquema ? 503 : 500 },
    );
  }
  return Response.json({ modelos: laboratorio.modelos, resumen: laboratorio.resumen });
}
