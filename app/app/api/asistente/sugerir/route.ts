import sharp from 'sharp';
import { sesionDeTienda } from '@/lib/inventario/api';
import { asistenteHabilitado } from '@/lib/asistente/acceso';
import { categoriaDelComercio } from '@/lib/asistente/categorias';
import { leerCuerpoAcotado, MAXIMO_CUERPO } from '@/lib/asistente/cuerpo';
import { esperarDentroDelPlazo, LIMITE_RESPUESTA_MS, plazoVencido } from '@/lib/asistente/plazo';

export const runtime = 'nodejs';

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
  if (datos.length < 1 || datos.length > MAXIMO_CUERPO) return false;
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
  const corte = new AbortController();
  const plazo = setTimeout(() => corte.abort(), LIMITE_RESPUESTA_MS);
  const fotoId = request.headers.get('x-foto-id') ?? '';
  const vencido = () => corte.signal.aborted || plazoVencido(inicio);

  try {
    const declarado = request.headers.get('content-length');
    if (declarado !== null) {
      const numero = Number(declarado);
      if (!Number.isFinite(numero) || numero < 1 || numero > MAXIMO_CUERPO) {
        await request.body?.cancel().catch(() => undefined);
        return respuesta('foto_invalida', fotoId);
      }
    }

    const { supabase, user, tenantId } = await sesionDeTienda();
    if (!user || !tenantId) {
      await request.body?.cancel().catch(() => undefined);
      return respuesta('no_disponible', fotoId, [], 401);
    }
    if (!asistenteHabilitado(tenantId)) {
      await request.body?.cancel().catch(() => undefined);
      return respuesta('no_disponible', fotoId, [], 403);
    }
    if (!/^[0-9a-f-]{36}$/i.test(fotoId)) {
      await request.body?.cancel().catch(() => undefined);
      return respuesta('foto_invalida', fotoId, [], 400);
    }
    if (vencido()) {
      await request.body?.cancel().catch(() => undefined);
      return respuesta('tiempo_agotado', fotoId);
    }

    const datos = await leerCuerpoAcotado(request, MAXIMO_CUERPO, corte.signal);
    if (datos === 'excede') return respuesta('foto_invalida', fotoId);
    if (datos === 'agotado' || vencido()) return respuesta('tiempo_agotado', fotoId);
    if (!(await fotoValida(datos)) || vencido()) return respuesta(vencido() ? 'tiempo_agotado' : 'foto_invalida', fotoId);

    const puerto = process.env.ASISTENTE_PUERTO || '18768';
    const secreto = process.env.ASISTENTE_SECRETO;
    if (!secreto) return respuesta('no_disponible', fotoId);

    const worker = await fetch(`http://127.0.0.1:${puerto}/sugerir`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(datos.length),
        'X-Asistente-Secreto': secreto,
      },
      body: new Uint8Array(datos),
      signal: corte.signal,
      cache: 'no-store',
    });
    const cuerpo = (await worker.json().catch(() => null)) as { estado?: string; sugerencias?: Sugerencia[] } | null;
    if (vencido()) return respuesta('tiempo_agotado', fotoId);
    if (!worker.ok || !cuerpo?.estado) return respuesta('no_disponible', fotoId);
    if (cuerpo.estado !== 'ok') return respuesta(cuerpo.estado, fotoId);

    const restante = LIMITE_RESPUESTA_MS - (performance.now() - inicio);
    const categorias = await esperarDentroDelPlazo(
      supabase
        .from('modelos')
        .select('categoria')
        .then((resultado) => (resultado.data ?? []).map((modelo) => String(modelo.categoria ?? ''))),
      restante,
    );
    if (categorias === 'agotado' || vencido()) return respuesta('tiempo_agotado', fotoId);

    const sugerencias = (cuerpo.sugerencias ?? []).slice(0, 3).map((item) => ({
      id: item.id,
      variante: item.variante ?? null,
      nombre: item.nombre,
      categoria: item.categoria,
      subcategoria: item.subcategoria,
      categoriaLocal: categoriaDelComercio(item.nombre, categorias) ?? categoriaDelComercio(item.categoria, categorias),
    }));
    if (vencido()) return respuesta('tiempo_agotado', fotoId);
    return Response.json(
      { version: '1.0.0', estado: 'ok', fotoId, sugerencias },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    const agotado = (error instanceof Error && error.name === 'AbortError') || vencido();
    return respuesta(agotado ? 'tiempo_agotado' : 'no_disponible', fotoId);
  } finally {
    clearTimeout(plazo);
  }
}
