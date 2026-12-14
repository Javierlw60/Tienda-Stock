import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { fechaLocal, nombreMedio, pesos } from '@/lib/ventas/dinero';
import { Comprobante } from './comprobante';

interface Item {
  piezaId: string;
  codigo: number;
  nombre: string;
  talle: string | null;
  color: string | null;
  precio: string | number;
  descuento: string | number;
}

interface Pago {
  medio: string;
  importe: string | number;
  recibido: string | number | null;
  vuelto: string | number;
}

interface Venta {
  id: string;
  numero: string;
  fecha: string;
  estado: string;
  subtotal: string | number;
  descuento: string | number;
  total: string | number;
  vendedor: string;
  comercio: string;
  items: Item[];
  pagos: Pago[];
}

export default async function FichaVenta({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('venta_resumen', { p_id: id, p_reusada: false });
  const { data: zona } = await supabase.rpc('zona_comercio');
  if (error || !data) notFound();
  const venta = data as Venta;
  const descuentosItems = venta.items.reduce((suma, item) => suma + Number(item.descuento), 0);

  return (
    <Comprobante>
      <article className="comprobante mx-auto w-full max-w-xl bg-white p-5 text-ink shadow-[0_8px_24px_rgba(50,39,95,0.06)] print:shadow-none">
        <p className="text-center text-xs font-semibold uppercase tracking-wide">Comprobante interno</p>
        <p className="mt-1 text-center text-xs">No es una factura fiscal.</p>
        <h1 className="mt-4 text-center text-2xl font-semibold">{venta.comercio}</h1>
        <p className="mt-1 text-center text-sm">Venta {venta.numero}</p>
        <p className="text-center text-sm text-muted">{fechaLocal(venta.fecha, typeof zona === 'string' ? zona : 'America/Argentina/Buenos_Aires')}</p>
        <p className="text-center text-sm text-muted">Vendedor {venta.vendedor} · {venta.estado === 'confirmada' ? 'Confirmada' : venta.estado}</p>
        <table className="mt-5 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-[#E7E2F5]">
              <th className="py-2 font-medium">Artículo</th>
              <th className="py-2 text-right font-medium">Importe</th>
            </tr>
          </thead>
          <tbody>
            {venta.items.map((item) => (
              <tr key={item.piezaId} className="border-b border-[#F3F0F8]">
                <td className="py-2 pr-3">
                  <span className="block font-medium">{item.nombre}</span>
                  <span className="text-xs text-muted">#{item.codigo} · {item.talle || '—'} · {item.color || '—'} · 1 u.</span>
                  {Number(item.descuento) > 0 && <span className="block text-xs">Descuento {pesos(item.descuento)}</span>}
                </td>
                <td className="py-2 text-right align-top">{pesos(item.precio)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="mt-4 space-y-1 text-sm">
          <div className="flex justify-between"><dt>Subtotal</dt><dd>{pesos(venta.subtotal)}</dd></div>
          <div className="flex justify-between"><dt>Descuentos</dt><dd>{pesos(descuentosItems + Number(venta.descuento))}</dd></div>
          <div className="flex justify-between text-base font-semibold"><dt>Total</dt><dd>{pesos(venta.total)}</dd></div>
        </dl>
        <ul className="mt-4 space-y-1 border-t border-[#E7E2F5] pt-3 text-sm">
          {venta.pagos.map((pago, indice) => (
            <li key={`${pago.medio}-${indice}`}>
              <div className="flex justify-between"><span>{nombreMedio(pago.medio)}</span><span>{pesos(pago.importe)}</span></div>
              {pago.medio === 'efectivo' && (
                <p className="text-xs text-muted">Recibido {pesos(pago.recibido)} · Vuelto {pesos(pago.vuelto)}</p>
              )}
            </li>
          ))}
        </ul>
        {descuentosItems + Number(venta.descuento) > 0 && (
          <p className="mt-4 text-xs text-muted">Descuento registrado por {venta.vendedor}.</p>
        )}
      </article>
    </Comprobante>
  );
}
