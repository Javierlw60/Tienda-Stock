import { createClient } from '@/lib/supabase/server';
import { fechaLocal, pesosVisible } from '@/lib/ventas/dinero';
import { LectorDevolucion } from './lector';

interface VentaBuscada {
  id: string;
  numero: string;
  fecha: string;
  total: string | number;
  unidades: number;
}

interface Operacion {
  id: string;
  numero: string;
  tipo: string;
  decision: string;
  fecha: string;
  ventaNumero: string;
  reintegroPendiente: string | number;
  reintegroRealizado: string | number;
}

export default async function PaginaDevoluciones({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; desde?: string; hasta?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const { data: zona } = await supabase.rpc('zona_comercio');
  const zonaTexto = typeof zona === 'string' ? zona : 'America/Argentina/Buenos_Aires';
  const { data: ventas } = await supabase.rpc('buscar_ventas_devolucion', {
    p_texto: params.q?.trim() || null,
    p_desde: params.desde || null,
    p_hasta: params.hasta || null,
  });
  const { data: historial } = await supabase.rpc('historial_devoluciones');
  const lista = (Array.isArray(ventas) ? ventas : []) as VentaBuscada[];
  const operaciones = (Array.isArray(historial) ? historial : []) as Operacion[];

  return (
    <div>
      <p className="text-sm font-medium text-[#32275F]">Posventa</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">Devoluciones</h1>
      <p className="mt-2 text-sm text-muted">Buscá la venta, elegí las unidades y confirmá. Escanear un código no devuelve la prenda.</p>
      <LectorDevolucion />
      <form className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem_10rem_auto]">
        <input name="q" defaultValue={params.q ?? ''} aria-label="Buscar venta" placeholder="Número, prenda o código" className="min-h-11 rounded-xl border border-line bg-white px-3" />
        <label className="text-sm font-medium">Desde
          <input name="desde" type="date" defaultValue={params.desde ?? ''} className="mt-1 min-h-11 w-full rounded-xl border border-line bg-white px-3" />
        </label>
        <label className="text-sm font-medium">Hasta
          <input name="hasta" type="date" defaultValue={params.hasta ?? ''} className="mt-1 min-h-11 w-full rounded-xl border border-line bg-white px-3" />
        </label>
        <button className="min-h-11 rounded-full bg-[#32275F] px-5 text-sm font-semibold text-white">Buscar</button>
      </form>
      <ul className="mt-4 space-y-3">
        {lista.length === 0 && <li className="rounded-3xl bg-white px-5 py-8 text-sm text-muted">No hay ventas con esos filtros.</li>}
        {lista.map((venta) => (
          <li key={venta.id} className="rounded-3xl bg-white p-4 shadow-[0_8px_24px_rgba(50,39,95,0.06)]">
            <a href={`/app/devoluciones/venta/${venta.id}`} className="flex min-h-11 items-center justify-between gap-3">
              <span>
                <strong className="block">Venta {venta.numero}</strong>
                <span className="text-sm text-muted">{fechaLocal(venta.fecha, zonaTexto)} · {venta.unidades} unidades</span>
              </span>
              <span className="font-semibold">{pesosVisible(venta.total)}</span>
            </a>
          </li>
        ))}
      </ul>
      <h2 className="mt-8 text-xl font-semibold">Historial</h2>
      <ul className="mt-3 space-y-3">
        {operaciones.length === 0 && <li className="text-sm text-muted">Todavía no hay devoluciones.</li>}
        {operaciones.map((operacion) => (
          <li key={operacion.id}>
            <a href={`/app/devoluciones/${operacion.id}`} className="flex min-h-11 items-center justify-between rounded-3xl bg-white px-4 py-3">
              <span>{operacion.numero} · venta {operacion.ventaNumero} · {operacion.tipo} · {operacion.decision}</span>
              <span>Pendiente {pesosVisible(operacion.reintegroPendiente)} · realizado {pesosVisible(operacion.reintegroRealizado)}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
