'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

function mensaje(error: { message: string }) {
  const texto = error.message.replace(/^.*ERROR:\s*/i, '').split('\n')[0]?.trim();
  return texto || 'No se pudo completar la operación';
}

function refrescar() {
  revalidatePath('/app');
  revalidatePath('/app/devoluciones');
  revalidatePath('/app/ventas');
  revalidatePath('/app/ventas/caja');
  revalidatePath('/app/stock');
}

export async function confirmarOperacion(entrada: {
  clave: string;
  ventaId: string;
  tipo: 'devolucion' | 'cambio';
  motivo: string;
  decision: 'aceptada' | 'rechazada';
  fundamento: string;
  observaciones: string;
  lineas: { piezaId: string; destino: 'en_stock' | 'merma'; observaciones: string }[];
  reintegros: { medio: string; importe: string; estado: string; sugerido: boolean; motivoExcepcion: string }[];
  entregas: { piezaId: string }[];
  fotos: { piezaId: string; ruta: string }[];
}) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('confirmar_operacion_comercial', {
    p_clave: entrada.clave,
    p_venta: entrada.ventaId,
    p_tipo: entrada.tipo,
    p_motivo: entrada.motivo,
    p_decision: entrada.decision,
    p_fundamento: entrada.fundamento,
    p_observaciones: entrada.observaciones,
    p_lineas: entrada.lineas,
    p_reintegros: entrada.reintegros.map((item) => ({
      medio: item.medio,
      importe: item.importe,
      estado: item.estado,
      sugerido: item.sugerido,
      motivoExcepcion: item.motivoExcepcion,
    })),
    p_entregas: entrada.entregas,
    p_fotos: entrada.fotos,
  });
  if (error) return { error: mensaje(error) };
  refrescar();
  return { ok: true as const, resumen: data };
}

export async function marcarReintegro(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('marcar_reintegro_realizado', { p_reintegro: id });
  if (error) return { error: mensaje(error) };
  refrescar();
  return { ok: true as const, resumen: data };
}

export async function abrirCajaParaDevolucion(efectivo: string, motivo: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc('abrir_caja', {
    p_efectivo_inicial: efectivo,
    p_observaciones: motivo.trim() || null,
    p_motivo_apertura: motivo.trim() || 'Apertura para devolución',
  });
  if (error) return { error: mensaje(error) };
  refrescar();
  return { ok: true as const };
}
