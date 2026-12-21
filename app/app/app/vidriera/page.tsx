import { createClient } from '@/lib/supabase/server';
import { firmarRutas } from '@/lib/inventario/fotos';
import { sugerirSlug } from '@/lib/vidriera/texto';
import { PanelVidriera, type AjusteVidriera, type ModeloVidriera } from './panel';

export const dynamic = 'force-dynamic';

export default async function PaginaVidriera() {
  const supabase = await createClient();
  const { data: local } = await supabase.from('tenants').select('nombre_local').maybeSingle();
  const { data: vidriera } = await supabase.from('vidrieras').select('*').maybeSingle();
  const { data: modelos } = await supabase
    .from('modelos')
    .select('id, nombre, categoria, oculto, destacado, estado_publicacion, reposicion_prevista, orden_vidriera')
    .order('orden_vidriera')
    .order('nombre');
  const { data: piezas } = await supabase.from('piezas').select('modelo_id, estado, talle, color');
  const { data: variantes } = await supabase.from('variantes').select('modelo_id, talle, color');
  const { data: fotos } = await supabase.from('fotografias').select('modelo_id, ruta_mini, principal');

  const miniPorModelo = new Map<string, string>();
  for (const foto of fotos ?? []) {
    if (!miniPorModelo.has(foto.modelo_id) || foto.principal) miniPorModelo.set(foto.modelo_id, foto.ruta_mini);
  }
  const firmas = await firmarRutas(supabase, [...miniPorModelo.values()]);
  const stock = new Map<string, number>();
  const etiquetas = new Map<string, Set<string>>();
  for (const pieza of piezas ?? []) {
    if (!pieza.modelo_id) continue;
    if (pieza.estado === 'en_stock' || pieza.estado === 'en_oferta') {
      stock.set(pieza.modelo_id, (stock.get(pieza.modelo_id) ?? 0) + 1);
    }
  }
  for (const variante of variantes ?? []) {
    const texto = [variante.talle, variante.color].filter(Boolean).join(' ');
    if (!texto) continue;
    const grupo = etiquetas.get(variante.modelo_id) ?? new Set<string>();
    grupo.add(texto);
    etiquetas.set(variante.modelo_id, grupo);
  }

  const lista: ModeloVidriera[] = (modelos ?? []).map((modelo) => ({
    id: modelo.id,
    nombre: modelo.nombre,
    categoria: modelo.categoria,
    publicado: !modelo.oculto && modelo.estado_publicacion === 'listo',
    conFoto: miniPorModelo.has(modelo.id),
    destacado: modelo.destacado,
    orden: modelo.orden_vidriera,
    reposicion: modelo.reposicion_prevista,
    disponibles: stock.get(modelo.id) ?? 0,
    variantes: [...(etiquetas.get(modelo.id) ?? [])].sort((a, b) => a.localeCompare(b, 'es')).join(' · '),
    foto: firmas.get(miniPorModelo.get(modelo.id) ?? '') ?? null,
  }));

  const ajuste: AjusteVidriera = {
    activa: vidriera?.activa ?? false,
    nombre: vidriera?.nombre_comercial ?? local?.nombre_local ?? '',
    slug: vidriera?.slug ?? sugerirSlug(local?.nombre_local ?? ''),
    descripcion: vidriera?.descripcion ?? '',
    contacto: vidriera?.contacto ?? '',
    whatsapp: vidriera?.whatsapp ?? '',
    pais: vidriera?.whatsapp_pais ?? null,
    horarios: vidriera?.horarios ?? '',
    mostrarPrecio: vidriera?.mostrar_precio ?? true,
    mostrarCantidad: vidriera?.mostrar_cantidad ?? false,
    sinStock: vidriera?.sin_stock === 'ocultar' ? 'ocultar' : 'mostrar',
    ocultarSinFoto: Boolean(vidriera?.ocultar_sin_foto),
    logo: Boolean(vidriera?.logo_ruta),
    clave: vidriera?.updated_at ?? 'nueva',
  };

  return <PanelVidriera ajuste={ajuste} modelos={lista} />;
}
