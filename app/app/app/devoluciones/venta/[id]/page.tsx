import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { asociarFotos, firmarRutas, varianteDeFoto } from '@/lib/inventario/fotos';
import { PanelDevolucion, type ItemDevolucion, type PrendaEntrega } from '../../panel';

export default async function PaginaVentaDevolucion({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ codigo?: string }>;
}) {
  const { id } = await params;
  const { codigo } = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('venta_para_devolucion', { p_venta: id });
  if (error || !data || typeof data !== 'object') notFound();
  const venta = data as {
    id: string;
    numero: string;
    fecha: string;
    total: number;
    descuento: number;
    reintegrado: number;
    pagos: { medio: string; importe: number }[];
    items: Omit<ItemDevolucion, 'foto'>[];
  };
  const { data: sesion } = await supabase.auth.getUser();
  const { data: perfil } = await supabase.from('users').select('rol, tenant_id').eq('id', sesion.user?.id ?? '').maybeSingle();
  const { data: caja } = await supabase.rpc('resumen_caja');
  const ids = venta.items.map((item) => item.piezaId);
  const { data: piezas } = await supabase.from('piezas').select('id, variante_id').in('id', ids);
  const { data: fotos } = await supabase.from('fotografias').select('pieza_id, ruta, ruta_mini, piezas!fotografias_pieza_id_fkey(variante_id)').in('pieza_id', ids);
  const asociadas = asociarFotos(
    (fotos ?? []).map((foto) => ({
      piezaId: foto.pieza_id,
      varianteId: varianteDeFoto(foto.piezas),
      mini: foto.ruta_mini,
      ficha: foto.ruta,
    })),
  );
  const firmas = await firmarRutas(
    supabase,
    (piezas ?? []).flatMap((pieza) => {
      const rutas = asociadas.de(pieza.id, pieza.variante_id);
      return rutas ? [rutas.mini] : [];
    }),
  );
  const items: ItemDevolucion[] = venta.items.map((item) => {
    const pieza = (piezas ?? []).find((fila) => fila.id === item.piezaId);
    const rutas = pieza ? asociadas.de(pieza.id, pieza.variante_id) : null;
    return { ...item, foto: firmas.get(rutas?.mini ?? '') ?? null };
  });
  const { data: disponibles } = await supabase
    .from('piezas')
    .select('id, codigo, nombre_generico, talle, color, precio_venta, estado, precio_oferta')
    .in('estado', ['en_stock', 'en_oferta'])
    .order('codigo');
  const entregas: PrendaEntrega[] = (disponibles ?? []).map((pieza) => ({
    id: pieza.id,
    codigo: pieza.codigo,
    nombre: pieza.nombre_generico,
    talle: pieza.talle,
    color: pieza.color,
    precio: Number(pieza.estado === 'en_oferta' && pieza.precio_oferta ? pieza.precio_oferta : pieza.precio_venta),
  }));

  return (
    <PanelDevolucion
      venta={{ ...venta, items }}
      codigoInicial={codigo ?? ''}
      dueno={perfil?.rol === 'dueno'}
      cajaAbierta={Boolean(caja)}
      tenantId={perfil?.tenant_id ?? ''}
      entregas={entregas}
    />
  );
}
