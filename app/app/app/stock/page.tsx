import { createClient } from '@/lib/supabase/server';
import { firmarRutas } from '@/lib/inventario/fotos';
import { InventarioVista, type PrendaVista } from './vista';

export default async function Pagina() {
  const supabase = await createClient();
  const { data: piezas } = await supabase
    .from('piezas')
    .select('id, codigo, nombre_generico, categoria, talle, color, estado, precio_venta, fecha_ingreso, variante_id, modelo_id')
    .order('codigo');
  const { data: fotos } = await supabase.from('fotografias').select('modelo_id, pieza_id, ruta, ruta_mini, principal');
  const { data: umbral } = await supabase.rpc('umbral_rotacion');
  const porModelo = new Map<string, { mini: string; ficha: string }>();
  const porPieza = new Map<string, { mini: string; ficha: string }>();
  for (const foto of fotos ?? []) {
    const rutas = { mini: foto.ruta_mini, ficha: foto.ruta };
    if (foto.pieza_id) porPieza.set(foto.pieza_id, rutas);
    if (!porModelo.has(foto.modelo_id) || foto.principal) porModelo.set(foto.modelo_id, rutas);
  }
  const firmas = await firmarRutas(
    supabase,
    [...porModelo.values(), ...porPieza.values()].flatMap((rutas) => [rutas.mini, rutas.ficha]),
  );
  const prendas: PrendaVista[] = (piezas ?? []).map((prenda) => {
    const rutas = porPieza.get(prenda.id) ?? porModelo.get(prenda.modelo_id ?? '');
    return {
    id: prenda.id,
    codigo: prenda.codigo,
    nombre: prenda.nombre_generico,
    categoria: prenda.categoria,
    talle: prenda.talle ?? '',
    color: prenda.color ?? '',
    estado: prenda.estado,
    precio: Number(prenda.precio_venta),
    fecha: prenda.fecha_ingreso,
    varianteId: prenda.variante_id ?? prenda.id,
    foto: firmas.get(rutas?.mini ?? '') ?? null,
    fotoFicha: firmas.get(rutas?.ficha ?? '') ?? null,
  };
  });

  return (
    <section>
      <h1 className="text-3xl font-semibold tracking-tight">Inventario</h1>
      <p className="mt-1 text-sm text-muted">Las prendas cargadas en la tienda, con su foto y su código.</p>
      <div className="mt-5">
        <InventarioVista prendas={prendas} umbral={typeof umbral === 'number' ? umbral : 15} />
      </div>
    </section>
  );
}
