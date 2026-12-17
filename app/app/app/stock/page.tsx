import { diaDelComercio } from '@/lib/inventario/rotacion';
import { createClient } from '@/lib/supabase/server';
import { asociarFotos, firmarRutas, varianteDeFoto } from '@/lib/inventario/fotos';
import { InventarioVista, type PrendaVista } from './vista';

export default async function Pagina() {
  const supabase = await createClient();
  const { data: piezas } = await supabase
    .from('piezas')
    .select('id, codigo, nombre_generico, categoria, talle, color, estado, precio_venta, fecha_ingreso, variante_id, modelo_id')
    .order('codigo');
  const { data: fotos } = await supabase
    .from('fotografias')
    .select('pieza_id, ruta, ruta_mini, piezas!fotografias_pieza_id_fkey(variante_id)');
  const { data: umbral } = await supabase.rpc('umbral_rotacion');
  const { data: zona } = await supabase.rpc('zona_comercio');
  const hoy = diaDelComercio(typeof zona === 'string' ? zona : undefined);
  const asociadas = asociarFotos(
    (fotos ?? []).map((foto) => ({
      piezaId: foto.pieza_id,
      varianteId: varianteDeFoto(foto.piezas),
      mini: foto.ruta_mini,
      ficha: foto.ruta,
    })),
  );
  const elegidas = (piezas ?? []).map((prenda) => asociadas.de(prenda.id, prenda.variante_id));
  const firmas = await firmarRutas(
    supabase,
    elegidas.flatMap((rutas) => (rutas ? [rutas.mini, rutas.ficha] : [])),
  );
  const prendas: PrendaVista[] = (piezas ?? []).map((prenda, indice) => {
    const rutas = elegidas[indice];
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
        <InventarioVista prendas={prendas} umbral={typeof umbral === 'number' ? umbral : 15} hoy={hoy} />
      </div>
    </section>
  );
}
