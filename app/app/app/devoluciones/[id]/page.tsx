import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { fechaLocal, nombreMedio, pesosVisible } from '@/lib/ventas/dinero';
import { BotonReintegro } from './reintegro';

export default async function ComprobanteDevolucion({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc('resumen_devolucion', { p_id: id });
  if (!data || typeof data !== 'object') notFound();
  const { data: zona } = await supabase.rpc('zona_comercio');
  const resumen = data as {
    numero: string;
    tipo: string;
    motivo: string;
    decision: string;
    fundamento: string;
    fecha: string;
    valorDevuelto: number;
    creditoReconocido: number;
    creditoAplicado: number;
    valorNuevo: number;
    cobrado: number;
    reintegroPendiente: number;
    reintegroRealizado: number;
    regimen: string;
    ventaNumero: string;
    ventaNuevaNumero: string | null;
    responsable: string;
    lineas: { codigo: number; nombre: string; destino: string | null; neto: number }[];
    entregas: { codigo: number; nombre: string; precio: number }[];
    reintegros: { id: string; medio: string; importe: number; estado: string }[];
  };

  return (
    <article className="rounded-3xl bg-white p-5 shadow-[0_8px_24px_rgba(50,39,95,0.06)]">
      <p className="text-sm font-medium text-[#32275F]">Comprobante interno, no fiscal</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">{resumen.numero}</h1>
      <p className="mt-2 text-sm text-muted">{fechaLocal(resumen.fecha, typeof zona === 'string' ? zona : 'America/Argentina/Buenos_Aires')} · {resumen.responsable}</p>
      <p className="mt-3 text-sm">Venta original {resumen.ventaNumero}. La venta original no se modificó.</p>
      {resumen.ventaNuevaNumero && <p className="text-sm">Entrega vinculada {resumen.ventaNuevaNumero}.</p>}
      <p className="mt-2 text-sm">{resumen.tipo} · {resumen.motivo} · {resumen.decision}</p>
      <p className="mt-1 text-sm">{resumen.fundamento}</p>
      <ul className="mt-4 space-y-2">
        {resumen.lineas.map((linea) => (
          <li key={linea.codigo} className="text-sm">#{linea.codigo} {linea.nombre} · {linea.destino ?? 'sin cambio de stock'} · {pesosVisible(linea.neto)}</li>
        ))}
      </ul>
      {resumen.entregas.length > 0 && (
        <ul className="mt-3 space-y-2">
          {resumen.entregas.map((linea) => (
            <li key={linea.codigo} className="text-sm">Entregada #{linea.codigo} {linea.nombre} · {pesosVisible(linea.precio)}</li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-sm">Valor devuelto {pesosVisible(resumen.valorDevuelto)}. Crédito reconocido {pesosVisible(resumen.creditoReconocido)}. Crédito aplicado {pesosVisible(resumen.creditoAplicado)}. Valor nuevo {pesosVisible(resumen.valorNuevo)}.</p>
      <p className="mt-2 font-semibold">Cobrado {pesosVisible(resumen.cobrado)}. Reintegro pendiente {pesosVisible(resumen.reintegroPendiente)}. Reintegro realizado {pesosVisible(resumen.reintegroRealizado)}.</p>
      <p className="mt-1 text-sm text-muted">{resumen.regimen === 'garantia' ? 'Reclamo de garantía.' : 'Operación comercial ordinaria.'}</p>
      <ul className="mt-2 space-y-2">
        {resumen.reintegros.map((reintegro) => (
          <li key={reintegro.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span>{nombreMedio(reintegro.medio)} {pesosVisible(reintegro.importe)} · {reintegro.estado}</span>
            {reintegro.estado !== 'realizado' && <BotonReintegro id={reintegro.id} />}
          </li>
        ))}
      </ul>
      <a href="/app/devoluciones" className="mt-5 inline-flex min-h-11 items-center text-sm font-medium text-[#32275F]">Volver</a>
    </article>
  );
}
