'use server';

import { createClient } from '@/lib/supabase/server';

const MENSAJES: Record<string, string> = {
  vendido: 'ya está vendida',
  merma: 'está dada de baja',
  devuelto: 'no está disponible para la venta',
};

export async function estadoDeCodigo(codigo: number) {
  if (!Number.isInteger(codigo) || codigo < 1) return 'Ese código no está en este comercio.';
  const supabase = await createClient();
  const { data } = await supabase.from('piezas').select('estado').eq('codigo', codigo).maybeSingle();
  if (!data) return `El código ${codigo} no está en este comercio.`;
  if (data.estado === 'en_stock' || data.estado === 'en_oferta') {
    return `La unidad ${codigo} sigue en stock. Actualizá la venta para cargarla.`;
  }
  const motivo = MENSAJES[data.estado] ?? 'no está disponible para la venta';
  return `La unidad ${codigo} ${motivo}.`;
}
