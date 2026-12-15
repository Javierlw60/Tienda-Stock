import { createClient } from '@/lib/supabase/server';
import { firmarRutas } from '@/lib/inventario/fotos';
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
    .select('nombre, rol, puede_descontar')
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
    .select('id, codigo, nombre_generico, categoria, talle, color, estado, precio_venta, precio_oferta, modelo_id')
    .in('estado', ['en_stock', 'en_oferta'])
    .order('codigo');
  const piezas = filas ?? [];
  const { data: fotos } = await supabase.from('fotografias').select('modelo_id, pieza_id, ruta_mini, principal');
  const porModelo = new Map<string, string>();
  const porPieza = new Map<string, string>();
  for (const foto of fotos ?? []) {
    if (foto.pieza_id) porPieza.set(foto.pieza_id, foto.ruta_mini);
    if (!porModelo.has(foto.modelo_id) || foto.principal) porModelo.set(foto.modelo_id, foto.ruta_mini);
  }
  const firmas = await firmarRutas(supabase, [...porModelo.values(), ...porPieza.values()]);
  const grupos = new Map<string, number>();
  for (const pieza of piezas) {
    const clave = `${pieza.modelo_id ?? pieza.id}|${pieza.talle ?? ''}|${pieza.color ?? ''}`;
    grupos.set(clave, (grupos.get(clave) ?? 0) + 1);
  }
  const prendas: PrendaCaja[] = piezas.map((pieza) => {
    const ruta = porPieza.get(pieza.id) ?? porModelo.get(pieza.modelo_id ?? '');
    const oferta = pieza.estado === 'en_oferta' && pieza.precio_oferta != null && Number(pieza.precio_oferta) > 0;
    return {
      id: pieza.id,
      codigo: pieza.codigo,
      nombre: pieza.nombre_generico,
      categoria: pieza.categoria,
      talle: pieza.talle ?? '',
      color: pieza.color ?? '',
      precio: String(oferta ? pieza.precio_oferta : pieza.precio_venta),
      variantes: grupos.get(`${pieza.modelo_id ?? pieza.id}|${pieza.talle ?? ''}|${pieza.color ?? ''}`) ?? 1,
      foto: firmas.get(ruta ?? '') ?? null,
    };
  });

  return (
    <Puesto
      prendas={prendas}
      responsable={responsable}
      puedeDescontar={perfil?.rol === 'dueno' || perfil?.puede_descontar === true}
    />
  );
}
