import type { SupabaseClient } from '@supabase/supabase-js';
import { reescribirUrlFirmada } from '@/lib/acceso-movil';

async function origenParaFirmas(): Promise<string | null> {
  try {
    const { headers } = await import('next/headers');
    const encabezados = await headers();
    const host = (encabezados.get('x-forwarded-host') || encabezados.get('host') || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (host === 'lab.tiendas-stock.com.ar' || host.startsWith('lab.tiendas-stock.com.ar:')) {
      return 'https://lab.tiendas-stock.com.ar';
    }
    return null;
  } catch {
    return null;
  }
}

const BALDE = 'prendas';

export type RutasFoto = {
  mini: string;
  ficha: string;
};

type FotoCandidata = {
  piezaId: string | null;
  varianteId: string | null;
  mini: string;
  ficha: string;
};

export function varianteDeFoto(
  relacion: { variante_id: string | null } | { variante_id: string | null }[] | null | undefined,
) {
  if (!relacion) return null;
  const fila = Array.isArray(relacion) ? relacion[0] : relacion;
  return fila?.variante_id ?? null;
}

// La foto de una unidad, o la que comparten las unidades idénticas de su variante.
// No toma la foto principal del modelo si pertenece a otro color o a otro talle.
export function asociarFotos(fotos: FotoCandidata[]) {
  const porPieza = new Map<string, RutasFoto>();
  const porVariante = new Map<string, RutasFoto>();
  for (const foto of fotos) {
    if (!foto.piezaId || !foto.mini) continue;
    const rutas: RutasFoto = { mini: foto.mini, ficha: foto.ficha || foto.mini };
    if (!porPieza.has(foto.piezaId)) porPieza.set(foto.piezaId, rutas);
    if (foto.varianteId && !porVariante.has(foto.varianteId)) porVariante.set(foto.varianteId, rutas);
  }
  return {
    de(piezaId: string, varianteId: string | null | undefined): RutasFoto | null {
      return porPieza.get(piezaId) ?? (varianteId ? (porVariante.get(varianteId) ?? null) : null);
    },
  };
}

export async function firmarRutas(supabase: SupabaseClient, rutas: string[]) {
  const mapa = new Map<string, string>();
  const origen = await origenParaFirmas();
  const unicas = [...new Set(rutas.filter(Boolean))];
  await Promise.all(
    unicas.map(async (ruta) => {
      const { data } = await supabase.storage.from(BALDE).createSignedUrl(ruta, 60 * 30);
      if (data?.signedUrl) mapa.set(ruta, reescribirUrlFirmada(data.signedUrl, origen));
    })
  );
  return mapa;
}

export async function subirDerivadas(
  supabase: SupabaseClient,
  tenantId: string,
  fotoId: string,
  ficha: Buffer,
  mini: Buffer
) {
  const ruta = `${tenantId}/${fotoId}/ficha.webp`;
  const rutaMini = `${tenantId}/${fotoId}/mini.webp`;
  const cargaFicha = await supabase.storage.from(BALDE).upload(ruta, ficha, {
    contentType: 'image/webp',
    upsert: false,
  });
  if (cargaFicha.error) throw new Error('No se pudo guardar la foto');
  const cargaMini = await supabase.storage.from(BALDE).upload(rutaMini, mini, {
    contentType: 'image/webp',
    upsert: false,
  });
  if (cargaMini.error) {
    await supabase.storage.from(BALDE).remove([ruta]);
    throw new Error('No se pudo guardar la miniatura');
  }
  return { ruta, rutaMini };
}

export async function borrarDerivadas(supabase: SupabaseClient, ruta: string, rutaMini: string) {
  await supabase.storage.from(BALDE).remove([ruta, rutaMini]);
}

export async function limpiarHuerfanas(supabase: SupabaseClient, tenantId: string) {
  const { data: carpetas } = await supabase.storage.from(BALDE).list(tenantId, { limit: 40 });
  if (!carpetas?.length) return;
  const { data: fotos } = await supabase.from('fotografias').select('ruta, ruta_mini').eq('tenant_id', tenantId);
  const usadas = new Set((fotos ?? []).flatMap((foto) => [foto.ruta, foto.ruta_mini]));
  const limite = Date.now() - 60 * 60 * 1000;
  const sueltas = carpetas
    .filter((carpeta) => {
      const momento = Date.parse(carpeta.created_at ?? '');
      return carpeta.name && !carpeta.name.includes('.') && Number.isFinite(momento) && momento < limite;
    })
    .flatMap((carpeta) => [`${tenantId}/${carpeta.name}/ficha.webp`, `${tenantId}/${carpeta.name}/mini.webp`])
    .filter((ruta) => !usadas.has(ruta));
  if (sueltas.length > 0) await supabase.storage.from(BALDE).remove(sueltas);
}
