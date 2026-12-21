import Link from 'next/link';
import { notFound } from 'next/navigation';
import { diaDelComercio } from '@/lib/inventario/rotacion';
import { createClient } from '@/lib/supabase/server';
import { asociarFotos, firmarRutas } from '@/lib/inventario/fotos';
import { FichaPrenda, type MovimientoFicha, type VarianteFicha } from './ficha';

export default async function Pagina({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: pieza } = await supabase
    .from('piezas')
    .select('id, codigo, nombre_generico, categoria, talle, color, notas, estado, precio_venta, fecha_ingreso, modelo_id, variante_id')
    .eq('id', id)
    .maybeSingle();
  if (!pieza?.modelo_id) notFound();

  const { data: modelo } = await supabase
    .from('modelos')
    .select('nombre, categoria, marca, descripcion, oculto, destacado, reposicion_prevista, estado_publicacion')
    .eq('id', pieza.modelo_id)
    .single();
  const { data: hermanas } = await supabase
    .from('piezas')
    .select('id, codigo, talle, color, estado, variante_id')
    .eq('modelo_id', pieza.modelo_id);
  const { data: fotos } = await supabase
    .from('fotografias')
    .select('ruta, pieza_id')
    .eq('modelo_id', pieza.modelo_id);
  const { data: movimientos } = await supabase
    .from('movimientos_stock')
    .select('id, tipo, motivo, cantidad, created_at')
    .eq('pieza_id', pieza.id)
    .order('created_at', { ascending: false });
  const { data: umbral } = await supabase.rpc('umbral_rotacion');
  const { data: zona } = await supabase.rpc('zona_comercio');
  const { data: perfil } = await supabase.rpc('datos_dueno', { p_id: pieza.id });
  const dueno = perfil !== null && typeof perfil === 'object';
  const datos = (perfil ?? {}) as { costo?: number; llave?: boolean; coeficiente?: number | null };
  const variantePorPieza = new Map((hermanas ?? []).map((hermana) => [hermana.id, hermana.variante_id]));
  const fotoElegida = asociarFotos(
    (fotos ?? []).map((foto) => ({
      piezaId: foto.pieza_id,
      varianteId: foto.pieza_id ? (variantePorPieza.get(foto.pieza_id) ?? null) : null,
      mini: foto.ruta,
      ficha: foto.ruta,
    })),
  ).de(pieza.id, pieza.variante_id);
  const firmas = await firmarRutas(supabase, fotoElegida ? [fotoElegida.ficha] : []);

  const grupos = new Map<string, VarianteFicha>();
  for (const hermana of hermanas ?? []) {
    const clave = hermana.variante_id ?? hermana.id;
    const actual: VarianteFicha = grupos.get(clave) ?? {
      id: clave,
      talle: hermana.talle ?? '',
      color: hermana.color ?? '',
      disponibles: 0,
      codigos: [],
    };
    actual.codigos.push(hermana.codigo);
    if (hermana.estado === 'en_stock') actual.disponibles += 1;
    grupos.set(clave, actual);
  }

  const historial: MovimientoFicha[] = (movimientos ?? []).map((movimiento) => ({
    id: movimiento.id,
    tipo: movimiento.tipo,
    motivo: movimiento.motivo,
    cantidad: movimiento.cantidad,
    fecha: movimiento.created_at,
  }));

  return (
    <section>
      <Link href="/app/stock" className="inline-flex min-h-11 items-center text-sm font-medium text-[#32275F]">
        Volver al inventario
      </Link>
      <h1 className="text-3xl font-semibold tracking-tight" translate="no">{modelo?.nombre ?? pieza.nombre_generico}</h1>
      <div className="mt-5">
        <FichaPrenda
          piezaId={pieza.id}
          foto={firmas.get(fotoElegida?.ficha ?? '') ?? null}
          nombre={modelo?.nombre ?? pieza.nombre_generico}
          categoria={modelo?.categoria ?? pieza.categoria}
          marca={modelo?.marca ?? ''}
          descripcion={modelo?.descripcion ?? ''}
          talle={pieza.talle ?? ''}
          color={pieza.color ?? ''}
          notas={pieza.notas ?? ''}
          codigo={pieza.codigo}
          precio={Number(pieza.precio_venta)}
          fecha={pieza.fecha_ingreso}
          estado={pieza.estado}
          umbral={typeof umbral === 'number' ? umbral : 15}
          hoy={diaDelComercio(typeof zona === 'string' ? zona : undefined)}
          dueno={dueno}
          costo={typeof datos.costo === 'number' ? datos.costo : datos.costo ? Number(datos.costo) : null}
          llave={Boolean(datos.llave)}
          coeficiente={datos.coeficiente === null || datos.coeficiente === undefined ? null : Number(datos.coeficiente)}
          oculto={Boolean(modelo?.oculto)}
          destacado={Boolean(modelo?.destacado)}
          reposicion={modelo?.reposicion_prevista ?? ''}
          publicacion={modelo?.estado_publicacion ?? 'borrador'}
          variantes={[...grupos.values()]}
          movimientos={historial}
        />
      </div>
    </section>
  );
}
