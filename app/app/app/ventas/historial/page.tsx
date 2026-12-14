import { createClient } from '@/lib/supabase/server';
import { fechaLocal, nombreMedio, pesos } from '@/lib/ventas/dinero';

interface ItemVenta {
  descuento: string | number;
  pieza: { nombre_generico: string; codigo: number } | { nombre_generico: string; codigo: number }[] | null;
}

interface PagoVenta {
  medio: string;
  importe: string | number;
}

interface VentaLista {
  id: string;
  comprobante_numero: string | null;
  fecha: string;
  total: string | number;
  descuento: string | number;
  estado: string;
  vendedor: { nombre: string } | { nombre: string }[] | null;
  items: ItemVenta[];
  pagos: PagoVenta[];
}

function uno<T>(valor: T | T[] | null) {
  if (Array.isArray(valor)) return valor[0] ?? null;
  return valor;
}

export default async function Historial({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; desde?: string; hasta?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: zona } = await supabase.rpc('zona_comercio');
  const zonaTexto = typeof zona === 'string' ? zona : 'America/Argentina/Buenos_Aires';
  let consulta = supabase
    .from('ventas')
    .select(`
      id, comprobante_numero, fecha, total, descuento, estado,
      vendedor:users!ventas_vendedor_id_fkey(nombre),
      items:venta_items(descuento, pieza:piezas(nombre_generico, codigo)),
      pagos:venta_pagos(medio, importe)
    `)
    .order('fecha', { ascending: false })
    .limit(80);
  if (params.desde) consulta = consulta.gte('fecha', `${params.desde}T00:00:00`);
  if (params.hasta) consulta = consulta.lte('fecha', `${params.hasta}T23:59:59`);
  const { data } = await consulta;
  const texto = (params.q ?? '').trim().toLowerCase();
  const ventas = ((data ?? []) as VentaLista[]).filter((venta) => {
    if (!texto) return true;
    const nombres = venta.items.map((item) => uno(item.pieza)?.nombre_generico ?? '').join(' ');
    const codigos = venta.items.map((item) => String(uno(item.pieza)?.codigo ?? '')).join(' ');
    return `${venta.comprobante_numero ?? ''} ${nombres} ${codigos}`.toLowerCase().includes(texto);
  });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-[#32275F]">Operaciones</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Historial de ventas</h1>
        </div>
        <a href="/app/ventas" className="inline-flex min-h-11 items-center text-sm font-medium text-[#32275F]">Volver a la venta</a>
      </div>
      <form className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_auto]">
        <input name="q" defaultValue={params.q ?? ''} aria-label="Buscar venta" placeholder="Número, prenda o código" className="min-h-11 rounded-xl border border-line bg-white px-3" />
        <input name="desde" type="date" defaultValue={params.desde ?? ''} aria-label="Desde" className="min-h-11 rounded-xl border border-line bg-white px-3" />
        <input name="hasta" type="date" defaultValue={params.hasta ?? ''} aria-label="Hasta" className="min-h-11 rounded-xl border border-line bg-white px-3" />
        <button className="min-h-11 rounded-full bg-[#32275F] px-5 text-sm font-semibold text-white">Filtrar</button>
      </form>
      <ul className="mt-4 space-y-3">
        {ventas.length === 0 && <li className="rounded-3xl bg-white px-5 py-8 text-sm text-muted">No hay ventas con esos filtros.</li>}
        {ventas.map((venta) => {
          const descuentos = Number(venta.descuento) + venta.items.reduce((suma, item) => suma + Number(item.descuento), 0);
          const vendedor = uno(venta.vendedor)?.nombre ?? '—';
          return (
            <li key={venta.id}>
              <a href={`/app/ventas/${venta.id}`} className="block rounded-3xl bg-white p-4 shadow-[0_8px_20px_rgba(50,39,95,0.04)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold">Venta {venta.comprobante_numero}</p>
                  <p className="text-sm text-muted">{fechaLocal(venta.fecha, zonaTexto)}</p>
                </div>
                <p className="mt-1 text-sm text-muted">{vendedor} · {venta.items.length === 1 ? '1 prenda' : `${venta.items.length} prendas`} · {venta.estado === 'confirmada' ? 'Confirmada' : venta.estado}</p>
                <p className="mt-1 truncate text-sm">{venta.items.map((item) => uno(item.pieza)?.nombre_generico).filter(Boolean).join(', ')}</p>
                <div className="mt-2 flex flex-wrap justify-between gap-2 text-sm">
                  <span>{venta.pagos.map((pago) => nombreMedio(pago.medio)).join(' + ') || 'Sin pagos'}</span>
                  <span>Descuentos {pesos(descuentos)}</span>
                  <span className="font-semibold">{pesos(venta.total)}</span>
                </div>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
