'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';

function mensaje(error: { message: string }) {
  const texto = error.message.replace(/^.*ERROR:\s*/i, '').split('\n')[0]?.trim();
  return texto || 'No se pudo completar la operación';
}

function refrescar() {
  revalidatePath('/app');
  revalidatePath('/app/ventas');
  revalidatePath('/app/ventas/caja');
  revalidatePath('/app/ventas/historial');
  revalidatePath('/tienda', 'layout');
}

export async function abrirCaja(efectivo: string, observaciones: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc('abrir_caja', {
    p_efectivo_inicial: efectivo,
    p_observaciones: observaciones.trim() || null,
  });
  if (error) return { error: mensaje(error) };
  refrescar();
  return { ok: true as const };
}

export async function registrarMovimiento(tipo: 'ingreso' | 'egreso', importe: string, motivo: string) {
  const supabase = await createClient();
  const { error } = await supabase.rpc('movimiento_caja', {
    p_tipo: tipo,
    p_importe: importe,
    p_motivo: motivo.trim(),
  });
  if (error) return { error: mensaje(error) };
  refrescar();
  return { ok: true as const };
}

export async function cerrarCaja(contado: string, observaciones: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('cerrar_caja', {
    p_efectivo_contado: contado,
    p_observaciones: observaciones.trim() || null,
  });
  if (error) return { error: mensaje(error) };
  refrescar();
  return { ok: true as const, cierre: data };
}

export async function confirmarVenta(entrada: {
  clave: string;
  items: { piezaId: string; tipo: string; valor: string }[];
  descuentoTipo: string;
  descuentoValor: string;
  pagos: { medio: string; importe: string; recibido?: string }[];
}) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('confirmar_venta', {
    p_clave: entrada.clave,
    p_items: entrada.items,
    p_descuento_tipo: entrada.descuentoTipo,
    p_descuento_valor: entrada.descuentoValor || '0',
    p_pagos: entrada.pagos,
  });
  if (error) return { error: mensaje(error) };
  refrescar();
  return { ok: true as const, venta: data as { id: string; numero: string; reusada: boolean } };
}
