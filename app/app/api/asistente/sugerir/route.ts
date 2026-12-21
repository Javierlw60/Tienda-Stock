import sharp from 'sharp';
import { sesionDeTienda } from '@/lib/inventario/api';
import { asistenteHabilitado } from '@/lib/asistente/acceso';
import { categoriaDelComercio } from '@/lib/asistente/categorias';

export const runtime = 'nodejs';

const LIMITE_MS = 1500;
const MAXIMO = 8_388_608;
const FORMATOS = new Set(['jpeg', 'png', 'webp']);

type Sugerencia = {
  id: string;
  variante: string | null;
  nombre: string;
  categoria: string;
  subcategoria: string;
};

function respuesta(estado: string, fotoId: string, sugerencias: Sugerencia[] = [], status = 200) {
  return Response.json(
    { version: '1.0.0', estado, fotoId, sugerencias },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

async function fotoValida(datos: Buffer) {
  if (datos.length < 1 || datos.length > MAXIMO) return false;
  try {
    const imagen = sharp(datos, { failOn: 'error', limitInputPixels: 20_000_000, animated: false });
    const meta = await imagen.metadata();
    if (!meta.format || !FORMATOS.has(meta.format)) return false;
    if ((meta.pages ?? 1) !== 1) return false;
    if (!meta.width || !meta.height || meta.width * meta.height > 20_000_000) return false;
    return true;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const inicio = performance.now();
  const { supabase, user, tenantId } = await sesionDeTienda();
  const fotoId = request.headers.get('x-foto-id') ?? '';
  if (!user || !tenantId) return respuesta('no_disponible', fotoId, [], 401);
  if (!asistenteHabilitado(tenantId)) return respuesta('no_disponible', fotoId, [], 403);
  if (!/^[0-9a-f-]{36}$/i.test(fotoId)) return respuesta('foto_invalida', fotoId, [], 400);

  const datos = Buffer.from(await request.arrayBuffer());
  if (!(await fotoValida(datos))) return respuesta('foto_invalida', fotoId);

  const puerto = process.env.ASISTENTE_PUERTO || '18768';
  const secreto = process.env.ASISTENTE_SECRETO;
  if (!secreto) return respuesta('no_disponible', fotoId);

  const restante = Math.max(1, LIMITE_MS - (performance.now() - inicio));
  const corte = new AbortController();
  const plazo = setTimeout(() => corte.abort(), restante);
  try {
    const worker = await fetch(`http://127.0.0.1:${puerto}/sugerir`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'X-Asistente-Secreto': secreto,
        'X-Foto-Id': fotoId,
      },
      body: datos,
      signal: corte.signal,
      cache: 'no-store',
    });
    const cuerpo = (await worker.json().catch(() => null)) as { estado?: string; sugerencias?: Sugerencia[] } | null;
    if (!worker.ok || !cuerpo?.estado) return respuesta('no_disponible', fotoId);
    if (performance.now() - inicio >= LIMITE_MS) return respuesta('tiempo_agotado', fotoId);
    if (cuerpo.estado !== 'ok') return respuesta(cuerpo.estado, fotoId);

    const { data: modelos } = await supabase.from('modelos').select('categoria');
    const categorias = (modelos ?? []).map((modelo) => String(modelo.categoria ?? ''));
    const sugerencias = (cuerpo.sugerencias ?? []).slice(0, 3).map((item) => ({
      id: item.id,
      variante: item.variante ?? null,
      nombre: item.nombre,
      categoria: item.categoria,
      subcategoria: item.subcategoria,
      categoriaLocal: categoriaDelComercio(item.nombre, categorias) ?? categoriaDelComercio(item.categoria, categorias),
    }));
    return Response.json(
      { version: '1.0.0', estado: 'ok', fotoId, sugerencias },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const agotado = error instanceof Error && error.name === 'AbortError';
    return respuesta(agotado ? 'tiempo_agotado' : 'no_disponible', fotoId);
  } finally {
    clearTimeout(plazo);
  }
}
