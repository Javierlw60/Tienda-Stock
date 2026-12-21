import { Suspense } from 'react';
import { fechaNumerica } from '@/lib/inventario/formato';
import { asociarFotos, firmarRutas, varianteDeFoto } from '@/lib/inventario/fotos';
import { createClient } from '@/lib/supabase/server';
import type { PlantillaEtiqueta } from '@/lib/etiquetas/hoja';
import { PanelEtiquetas, type LoteEtiqueta, type UnidadEtiqueta } from './panel';

export default async function PaginaEtiquetas({
  searchParams,
}: {
  searchParams: Promise<{ piezas?: string }>;
}) {
  const parametros = await searchParams;
  const piezasIniciales = (parametros.piezas ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id));
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: perfil } = await supabase
    .from('users')
    .select('tenant_id, tenants(nombre_local, logo_url)')
    .eq('id', user?.id ?? '')
    .maybeSingle();
  const tenant = perfil?.tenants as { nombre_local?: string; logo_url?: string | null } | null;
  const { data: vidriera } = await supabase
    .from('vidrieras')
    .select('nombre_comercial, logo_ruta')
    .eq('tenant_id', perfil?.tenant_id ?? '')
    .maybeSingle();
  const rutaLogo = vidriera?.logo_ruta ?? null;
  const firmas = rutaLogo ? await firmarRutas(supabase, [rutaLogo]) : new Map<string, string>();
  const logoRemoto = tenant?.logo_url && /^https?:\/\//.test(tenant.logo_url) ? tenant.logo_url : null;
  const logoReal = firmas.get(rutaLogo ?? '') ?? logoRemoto;
  const esAlfaDeLaboratorio = process.env.LABORATORIO_VISUAL === 'local' && (tenant?.nombre_local === 'Tienda Alfa' || vidriera?.nombre_comercial === 'Tienda Alfa');
  const logo = logoReal ?? (esAlfaDeLaboratorio ? '/laboratorio/logo-alfa.svg' : null);

  const { data: piezas } = await supabase
    .from('piezas')
    .select('id, codigo, nombre_generico, categoria, talle, color, precio_venta, fecha_ingreso, variante_id')
    .order('codigo');
  const { data: ingresos } = await supabase
    .from('ingresos')
    .select('id, codigos, created_at')
    .order('created_at', { ascending: false });

  const lotePorCodigo = new Map<number, string>();
  const lotes: LoteEtiqueta[] = (ingresos ?? []).map((ingreso) => {
    const codigos = [...(ingreso.codigos ?? [])].sort((a, b) => a - b);
    for (const numero of codigos) {
      if (!lotePorCodigo.has(numero)) lotePorCodigo.set(numero, ingreso.id);
    }
    const primero = codigos[0];
    const ultimo = codigos.at(-1);
    const rango = primero === undefined ? 'sin códigos' : primero === ultimo ? `#${primero}` : `#${primero} a #${ultimo}`;
    return { id: ingreso.id, texto: `${fechaNumerica(ingreso.created_at)} · ${rango}` };
  });

  const { data: fotos } = await supabase
    .from('fotografias')
    .select('pieza_id, ruta_mini, piezas!fotografias_pieza_id_fkey(variante_id)');
  const asociadas = asociarFotos(
    (fotos ?? []).map((foto) => ({
      piezaId: foto.pieza_id,
      varianteId: varianteDeFoto(foto.piezas),
      mini: foto.ruta_mini,
      ficha: foto.ruta_mini,
    })),
  );

  const { data: plantillasDb } = await supabase
    .from('plantillas_etiqueta')
    .select('id, nombre, orientacion, ancho_mm, alto_mm, margen_superior_mm, margen_inferior_mm, margen_izquierdo_mm, margen_derecho_mm, separacion_horizontal_mm, separacion_vertical_mm, filas, columnas')
    .order('nombre');
  const plantillas: PlantillaEtiqueta[] = (plantillasDb ?? []).map((fila) => ({
    id: fila.id,
    nombre: fila.nombre,
    orientacion: fila.orientacion === 'horizontal' ? 'horizontal' : 'vertical',
    ancho: Number(fila.ancho_mm),
    alto: Number(fila.alto_mm),
    margenSuperior: Number(fila.margen_superior_mm),
    margenInferior: Number(fila.margen_inferior_mm),
    margenIzquierdo: Number(fila.margen_izquierdo_mm),
    margenDerecho: Number(fila.margen_derecho_mm),
    separacionHorizontal: Number(fila.separacion_horizontal_mm),
    separacionVertical: Number(fila.separacion_vertical_mm),
    filas: fila.filas,
    columnas: fila.columnas,
  }));

  const unidades: UnidadEtiqueta[] = (piezas ?? []).map((pieza) => {
    const ruta = asociadas.de(pieza.id, pieza.variante_id)?.mini ?? null;
    return {
      id: pieza.id,
      codigo: pieza.codigo,
      nombre: pieza.nombre_generico,
      categoria: pieza.categoria,
      talle: pieza.talle ?? '',
      color: pieza.color ?? '',
      precio: Number(pieza.precio_venta),
      fecha: pieza.fecha_ingreso,
      loteId: lotePorCodigo.get(pieza.codigo) ?? null,
      foto: ruta ? `/api/inventario/miniatura?ruta=${encodeURIComponent(ruta)}` : null,
    };
  });

  return (
    <Suspense fallback={<p className="text-sm text-muted">Cargando etiquetas…</p>}>
      <PanelEtiquetas
        comercio={vidriera?.nombre_comercial || tenant?.nombre_local || 'Tienda'}
        logo={logo}
        unidades={unidades}
        lotes={lotes}
        piezasIniciales={piezasIniciales}
        plantillasIniciales={plantillas}
      />
    </Suspense>
  );
}
