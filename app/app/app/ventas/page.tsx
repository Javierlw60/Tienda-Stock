import { Suspense } from 'react';
import { createClient } from '@/lib/supabase/server';
import { asociarFotos, varianteDeFoto } from '@/lib/inventario/fotos';
import { Apertura, Puesto, VentaRealizada, type PrendaCaja } from './puesto';

export default async function PaginaVentas({
  searchParams,
}: {
  searchParams: Promise<{ venta?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: perfil } = await supabase
    .from('users')
    .select('nombre, rol, puede_descontar, tenant_id')
    .eq('id', user?.id ?? '')
    .maybeSingle();
  const { data: caja } = await supabase.rpc('resumen_caja');
  const responsable = perfil?.nombre ?? 'El turno';

  if (params.venta) {
    const { data } = await supabase.rpc('venta_resumen', { p_id: params.venta, p_reusada: false });
    if (data && typeof data === 'object') {
      const venta = data as { id: string; numero: string; total: string | number; pagos: { medio: string; importe: string | number; vuelto?: string | number }[] };
      return <VentaRealizada venta={venta} />;
    }
  }

  if (!caja) {
    return (
      <div>
        <div className="mb-4 flex justify-end">
          <a href="/app/ventas/historial" className="inline-flex min-h-11 items-center text-sm font-medium text-[#32275F]">Historial</a>
        </div>
        <Apertura responsable={responsable} />
      </div>
    );
  }

  const { data: filas } = await supabase
    .from('piezas')
    .select('id, codigo, nombre_generico, categoria, talle, color, estado, precio_venta, precio_oferta, fecha_ingreso, modelo_id, variante_id')
    .in('estado', ['en_stock', 'en_oferta'])
    .order('codigo');
  const piezas = filas ?? [];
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
  const elegidas = piezas.map((pieza) => asociadas.de(pieza.id, pieza.variante_id));
  const grupos = new Map<string, number>();
  for (const pieza of piezas) {
    const clave = `${pieza.modelo_id ?? pieza.id}|${pieza.talle ?? ''}|${pieza.color ?? ''}`;
    grupos.set(clave, (grupos.get(clave) ?? 0) + 1);
  }
  const prendas: PrendaCaja[] = piezas.map((pieza, indice) => {
    const ruta = elegidas[indice]?.mini;
    const oferta = pieza.estado === 'en_oferta' && pieza.precio_oferta != null && Number(pieza.precio_oferta) > 0;
    return {
      id: pieza.id,
      codigo: pieza.codigo,
      nombre: pieza.nombre_generico,
      modeloId: pieza.modelo_id,
      categoria: pieza.categoria,
      talle: pieza.talle ?? '',
      color: pieza.color ?? '',
      precio: String(oferta ? pieza.precio_oferta : pieza.precio_venta),
      fecha: pieza.fecha_ingreso,
      variantes: grupos.get(`${pieza.modelo_id ?? pieza.id}|${pieza.talle ?? ''}|${pieza.color ?? ''}`) ?? 1,
      foto: ruta ? `/api/inventario/miniatura?ruta=${encodeURIComponent(ruta)}` : null,
    };
  });

  return (
    <Suspense fallback={<p className="text-sm text-muted">Cargando la venta…</p>}>
      <Puesto
        prendas={prendas}
        responsable={responsable}
        puedeDescontar={perfil?.rol === 'dueno' || perfil?.puede_descontar === true}
        usuarioId={user?.id ?? ''}
        comercioId={perfil?.tenant_id ?? ''}
      />
    </Suspense>
  );
}
