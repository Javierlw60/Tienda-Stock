import { createClient } from '@/lib/supabase/server';
import { firmarRutas } from '@/lib/inventario/fotos';
import { PanelTienda, type PartePanel, type PrendaPanel } from './panel-tienda';

const PORCIONES = ['#5B4BB5', '#7A6AD4', '#A394E6', '#C7BEF2'];

function pesos(valor: number | null) {
  if (valor === null || Number.isNaN(Number(valor))) return '—';
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(Number(valor));
}

export default async function Dashboard() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: perfil } = await supabase.from('users').select('nombre, rol').eq('id', user?.id ?? '').maybeSingle();
  const consultaPrendas = await supabase
    .from('piezas')
    .select('id, codigo, nombre_generico, categoria, color, talle, estado, precio_venta, modelo_id')
    .order('codigo');
  const prendas = consultaPrendas.error ? null : (consultaPrendas.data ?? []);
  const { data: fotos } = await supabase.from('fotografias').select('modelo_id, pieza_id, ruta_mini, principal');
  const porModelo = new Map<string, string>();
  const porPieza = new Map<string, string>();
  for (const foto of fotos ?? []) {
    if (foto.pieza_id) porPieza.set(foto.pieza_id, foto.ruta_mini);
    if (!porModelo.has(foto.modelo_id) || foto.principal) porModelo.set(foto.modelo_id, foto.ruta_mini);
  }
  const firmas = await firmarRutas(supabase, [...porModelo.values(), ...porPieza.values()]);
  const consultaEquipo = await supabase.from('users').select('id', { count: 'exact', head: true }).eq('activo', true);
  const enStock = prendas?.filter((prenda) => prenda.estado === 'en_stock') ?? [];
  const fuera = prendas === null ? null : prendas.length - enStock.length;
  const codigos = enStock.map((prenda) => prenda.codigo);
  const categorias = new Map<string, number>();
  for (const prenda of enStock) categorias.set(prenda.categoria || 'Sin categoría', (categorias.get(prenda.categoria || 'Sin categoría') ?? 0) + 1);
  const partes: PartePanel[] = [...categorias.entries()].map(([nombre, cantidad], indice) => ({
    nombre,
    cantidad,
    color: PORCIONES[indice % PORCIONES.length],
  }));
  const visibles: PrendaPanel[] = enStock.map((prenda) => ({
    id: prenda.id,
    codigo: prenda.codigo,
    nombre: prenda.nombre_generico,
    categoria: prenda.categoria,
    color: prenda.color,
    talle: prenda.talle,
    precio: pesos(prenda.precio_venta),
    foto: firmas.get(porPieza.get(prenda.id) ?? porModelo.get(prenda.modelo_id ?? '') ?? '') ?? null,
  }));

  return (
    <PanelTienda
      saludo={perfil?.nombre ?? 'tienda'}
      detalle={perfil?.rol === 'dueno' ? 'Dueño' : 'Empleado'}
      enStock={prendas === null ? null : enStock.length}
      equipo={consultaEquipo.error ? null : consultaEquipo.count}
      categorias={prendas === null ? null : partes.length}
      rango={codigos.length > 0 ? `${Math.min(...codigos)}–${Math.max(...codigos)}` : null}
      partes={partes}
      aviso={
        prendas === null
          ? null
          : fuera === 0
            ? `Las ${enStock.length} prendas cargadas están en stock.`
            : `${fuera} prendas no están en stock. ${enStock.length} siguen disponibles.`
      }
      prendas={visibles}
    />
  );
}
