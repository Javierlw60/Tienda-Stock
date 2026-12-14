import { createClient } from '@/lib/supabase/server';
import { PanelCaja, type ResumenCaja } from './panel';

export default async function PaginaCaja() {
  const supabase = await createClient();
  const { data: zona } = await supabase.rpc('zona_comercio');
  const { data: resumen } = await supabase.rpc('resumen_caja');
  const { data: cerradas } = await supabase
    .from('sesiones_caja')
    .select('id, cerrada_en, diferencia, efectivo_contado, efectivo_esperado')
    .eq('estado', 'cerrada')
    .order('cerrada_en', { ascending: false })
    .limit(8);

  return (
    <div>
      <div className="mb-4 flex justify-end gap-4 text-sm font-medium">
        <a href="/app/ventas" className="inline-flex min-h-11 items-center text-[#32275F]">Volver a la venta</a>
        <a href="/app/ventas/historial" className="inline-flex min-h-11 items-center text-[#32275F]">Historial</a>
      </div>
      {resumen ? (
        <PanelCaja
          resumen={resumen as ResumenCaja}
          zona={typeof zona === 'string' ? zona : 'America/Argentina/Buenos_Aires'}
          cierres={(cerradas ?? []).map((cierre) => ({
            id: cierre.id,
            cerradaEn: cierre.cerrada_en,
            diferencia: cierre.diferencia,
            contado: cierre.efectivo_contado,
            esperado: cierre.efectivo_esperado,
          }))}
        />
      ) : (
        <section className="rounded-3xl bg-white p-6 shadow-[0_8px_24px_rgba(50,39,95,0.06)]">
          <h1 className="text-3xl font-semibold tracking-tight">Caja cerrada</h1>
          <p className="mt-2 text-sm text-muted">Abrí la caja desde la pantalla de venta para empezar un turno.</p>
          <a href="/app/ventas" className="mt-5 inline-flex min-h-12 items-center rounded-full bg-[#32275F] px-6 font-semibold text-white">Abrir caja</a>
        </section>
      )}
    </div>
  );
}
