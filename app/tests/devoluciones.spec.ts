import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { clienteAdmin, clienteAnon, ingresar, PASSWORD } from './soporte';

test.use({ channel: 'msedge' });

const NOMBRE = 'Prueba devolución';
const capturas = path.join(process.cwd(), '..', 'evidencias', 'laboratorio', 'capturas');

async function sesion(email: string) {
  const supabase = clienteAnon();
  const { error } = await supabase.auth.signInWithPassword({ email, password: PASSWORD });
  expect(error).toBeNull();
  return supabase;
}

async function limpiar() {
  const admin = clienteAdmin();
  const { error } = await admin.rpc('retirar_prueba_devolucion', { p_nombre: NOMBRE });
  expect(error).toBeNull();
}

async function alta(cantidad: number) {
  const bruno = await sesion('bruno.beta@tienda-stock.test');
  const ingreso = await bruno.rpc('ingresar_mercaderia', {
    p_clave: crypto.randomUUID(),
    p_modelo_id: null,
    p_nombre: NOMBRE,
    p_categoria: 'remera',
    p_marca: '',
    p_descripcion: '',
    p_talle: 'M',
    p_color: 'negro',
    p_cantidad: cantidad,
    p_precio_compra: 1000,
    p_notas: '',
    p_ruta: null,
    p_ruta_mini: null,
    p_ancho: null,
    p_alto: null,
    p_bytes: null,
  });
  expect(ingreso.error).toBeNull();
  const piezas = ingreso.data.piezaIds as string[];
  const admin = clienteAdmin();
  const { data } = await admin.from('piezas').select('id, codigo, precio_venta').in('id', piezas).order('codigo');
  return { bruno, piezas: data ?? [] };
}

async function abrirCajaBeta(bruno: Awaited<ReturnType<typeof sesion>>) {
  const resumen = await bruno.rpc('resumen_caja');
  if (!resumen.data) {
    const abierta = await bruno.rpc('abrir_caja', {
      p_efectivo_inicial: 80000,
      p_observaciones: 'Prueba devolución',
      p_motivo_apertura: 'Prueba devolución',
    });
    expect(abierta.error).toBeNull();
  }
}

async function vender(
  bruno: Awaited<ReturnType<typeof sesion>>,
  piezas: { id: string; precio_venta: number }[],
  pagos?: { medio: string; importe: number; recibido?: number }[],
  descuento = 0,
) {
  const subtotal = piezas.reduce((suma, pieza) => suma + Number(pieza.precio_venta), 0);
  const total = subtotal - descuento;
  const venta = await bruno.rpc('confirmar_venta', {
    p_clave: crypto.randomUUID(),
    p_items: piezas.map((pieza) => ({ piezaId: pieza.id, tipo: 'ninguno', valor: '' })),
    p_descuento_tipo: descuento > 0 ? 'importe' : 'ninguno',
    p_descuento_valor: descuento,
    p_pagos: (pagos ?? [{ medio: 'efectivo', importe: total, recibido: total }]).map((pago) => ({
      medio: pago.medio,
      importe: pago.importe.toFixed(2),
      ...(pago.medio === 'efectivo' ? { recibido: (pago.recibido ?? pago.importe).toFixed(2) } : {}),
    })),
  });
  expect(venta.error).toBeNull();
  return venta.data as { id: string; total: number };
}

async function devolver(
  bruno: Awaited<ReturnType<typeof sesion>>,
  ventaId: string,
  piezaId: string,
  destino: 'en_stock' | 'merma',
  importe: number,
  clave = crypto.randomUUID(),
) {
  return bruno.rpc('confirmar_operacion_comercial', {
    p_clave: clave,
    p_venta: ventaId,
    p_tipo: 'devolucion',
    p_motivo: destino === 'merma' ? 'defecto' : 'error_carga',
    p_decision: 'aceptada',
    p_fundamento: 'Prueba de devolución',
    p_observaciones: '',
    p_lineas: [{ piezaId, destino, observaciones: '' }],
    p_reintegros: [{ medio: 'efectivo', importe: importe.toFixed(2), estado: 'realizado', sugerido: true, motivoExcepcion: '' }],
    p_entregas: [],
    p_fotos: [],
  });
}

test.beforeAll(limpiar);
test.afterAll(async () => {
  await limpiar();
  const bruno = await sesion('bruno.beta@tienda-stock.test');
  const resumen = await bruno.rpc('resumen_caja');
  if (resumen.data) {
    const esperado = Number((resumen.data as { efectivoEsperado: number }).efectivoEsperado);
    await bruno.rpc('cerrar_caja', { p_efectivo_contado: esperado, p_observaciones: 'Cierre de prueba devolución' });
  }
  const admin = clienteAdmin();
  const ventas = await admin.from('ventas').select('id', { count: 'exact', head: true });
  const piezas = await admin.from('piezas').select('id', { count: 'exact', head: true });
  const fotos = await admin.from('fotografias').select('id', { count: 'exact', head: true });
  expect(ventas.count).toBe(7);
  expect(piezas.count).toBe(67);
  expect(fotos.count).toBe(29);
});

test('devolución total, parcial, merma y doble devolución', async () => {
  const { bruno, piezas } = await alta(3);
  await abrirCajaBeta(bruno);
  const venta = await vender(bruno, piezas);
  const detalle = await bruno.rpc('venta_para_devolucion', { p_venta: venta.id });
  expect(detalle.error).toBeNull();
  const items = detalle.data.items as { piezaId: string; neto: number }[];

  const parcial = await devolver(bruno, venta.id, items[0].piezaId, 'en_stock', Number(items[0].neto));
  expect(parcial.error).toBeNull();
  const admin = clienteAdmin();
  const reingreso = await admin.from('piezas').select('estado, codigo').eq('id', items[0].piezaId).single();
  expect(reingreso.data?.estado).toBe('en_stock');

  const repetida = await devolver(bruno, venta.id, items[0].piezaId, 'en_stock', Number(items[0].neto));
  expect(repetida.error?.message ?? '').toMatch(/ya fue devuelta|no está vendida/i);

  const merma = await devolver(bruno, venta.id, items[1].piezaId, 'merma', Number(items[1].neto));
  expect(merma.error).toBeNull();
  const danada = await admin.from('piezas').select('estado').eq('id', items[1].piezaId).single();
  expect(danada.data?.estado).toBe('merma');

  const ultima = await devolver(bruno, venta.id, items[2].piezaId, 'en_stock', Number(items[2].neto));
  expect(ultima.error).toBeNull();
  const original = await admin.from('ventas').select('total, estado').eq('id', venta.id).single();
  expect(original.data?.estado).toBe('confirmada');
  expect(Number(original.data?.total)).toBe(Number(venta.total));
});

test('la misma clave no confirma dos veces y el precio actual no cambia el reintegro', async () => {
  const { bruno, piezas } = await alta(1);
  await abrirCajaBeta(bruno);
  const venta = await vender(bruno, piezas);
  const detalle = await bruno.rpc('venta_para_devolucion', { p_venta: venta.id });
  const neto = Number(detalle.data.items[0].neto);
  const admin = clienteAdmin();
  await admin.from('piezas').update({ precio_venta: Number(piezas[0].precio_venta) + 500 }).eq('id', piezas[0].id);
  const clave = crypto.randomUUID();
  const [primera, segunda] = await Promise.all([
    devolver(bruno, venta.id, piezas[0].id, 'en_stock', neto, clave),
    devolver(bruno, venta.id, piezas[0].id, 'en_stock', neto, clave),
  ]);
  expect(primera.error).toBeNull();
  expect(segunda.error).toBeNull();
  expect(primera.data.id).toBe(segunda.data.id);
  expect(Number(primera.data.reintegrado)).toBe(neto);
});

test('descuento general, pago combinado, cambio y aislamiento', async () => {
  const { bruno, piezas } = await alta(3);
  await abrirCajaBeta(bruno);
  const total = Number(piezas[0].precio_venta) + Number(piezas[1].precio_venta) - 100;
  const efectivo = Math.round((total / 2) * 100) / 100;
  const venta = await vender(
    bruno,
    piezas.slice(0, 2),
    [
      { medio: 'efectivo', importe: efectivo, recibido: efectivo },
      { medio: 'transferencia', importe: Math.round((total - efectivo) * 100) / 100 },
    ],
    100,
  );
  const detalle = await bruno.rpc('venta_para_devolucion', { p_venta: venta.id });
  const items = detalle.data.items as { piezaId: string; neto: number }[];
  const suma = items.reduce((acc, item) => acc + Number(item.neto), 0);
  expect(Math.round(suma * 100) / 100).toBe(Number(venta.total));

  const parcial = await bruno.rpc('confirmar_operacion_comercial', {
    p_clave: crypto.randomUUID(),
    p_venta: venta.id,
    p_tipo: 'devolucion',
    p_motivo: 'otro',
    p_decision: 'aceptada',
    p_fundamento: 'Prueba de pago combinado',
    p_observaciones: '',
    p_lineas: [{ piezaId: items[0].piezaId, destino: 'en_stock', observaciones: '' }],
    p_reintegros: [
      { medio: 'efectivo', importe: (Number(items[0].neto) / 2).toFixed(2), estado: 'realizado', sugerido: true, motivoExcepcion: '' },
      { medio: 'transferencia', importe: (Number(items[0].neto) - Number((Number(items[0].neto) / 2).toFixed(2))).toFixed(2), estado: 'pendiente', sugerido: true, motivoExcepcion: '' },
    ],
    p_entregas: [],
    p_fotos: [],
  });
  expect(parcial.error).toBeNull();
  expect((parcial.data.reintegros as { estado: string }[]).some((item) => item.estado === 'pendiente')).toBeTruthy();

  const diferencia = Math.round((Number(piezas[2].precio_venta) - Number(items[1].neto)) * 100) / 100;
  const cambio = await bruno.rpc('confirmar_operacion_comercial', {
    p_clave: crypto.randomUUID(),
    p_venta: venta.id,
    p_tipo: 'cambio',
    p_motivo: 'cambio',
    p_decision: 'aceptada',
    p_fundamento: 'Prueba de cambio',
    p_observaciones: '',
    p_lineas: [{ piezaId: items[1].piezaId, destino: 'en_stock', observaciones: '' }],
    p_reintegros: diferencia > 0
      ? [{ medio: 'efectivo', importe: diferencia.toFixed(2), estado: 'realizado', sugerido: true, motivoExcepcion: '' }]
      : diferencia < 0
        ? [{ medio: 'efectivo', importe: Math.abs(diferencia).toFixed(2), estado: 'realizado', sugerido: true, motivoExcepcion: '' }]
        : [],
    p_entregas: [{ piezaId: piezas[2].id }],
    p_fotos: [],
  });
  expect(cambio.error).toBeNull();
  expect(cambio.data.ventaNuevaId).toBeTruthy();

  const alfa = await sesion('elena.alfa@tienda-stock.test');
  const ajena = await alfa.rpc('venta_para_devolucion', { p_venta: venta.id });
  expect(ajena.error).toBeTruthy();

  const mara = await sesion('mara.beta@tienda-stock.test');
  const otra = await alta(1);
  await abrirCajaBeta(otra.bruno);
  const ventaMara = await vender(otra.bruno, otra.piezas);
  const vista = await mara.rpc('venta_para_devolucion', { p_venta: ventaMara.id });
  const neto = Number(vista.data.items[0].neto);
  const empleada = await mara.rpc('confirmar_operacion_comercial', {
    p_clave: crypto.randomUUID(),
    p_venta: ventaMara.id,
    p_tipo: 'devolucion',
    p_motivo: 'defecto',
    p_decision: 'aceptada',
    p_fundamento: 'Empleada acepta defecto',
    p_observaciones: '',
    p_lineas: [{ piezaId: otra.piezas[0].id, destino: 'en_stock', observaciones: '' }],
    p_reintegros: [{ medio: 'efectivo', importe: neto.toFixed(2), estado: 'pendiente', sugerido: false, motivoExcepcion: 'Cambio de medio' }],
    p_entregas: [],
    p_fotos: [],
  });
  expect(empleada.error?.message ?? '').toMatch(/dueño/i);

  const aceptada = await mara.rpc('confirmar_operacion_comercial', {
    p_clave: crypto.randomUUID(),
    p_venta: ventaMara.id,
    p_tipo: 'devolucion',
    p_motivo: 'defecto',
    p_decision: 'aceptada',
    p_fundamento: 'Empleada acepta defecto',
    p_observaciones: '',
    p_lineas: [{ piezaId: otra.piezas[0].id, destino: 'en_stock', observaciones: '' }],
    p_reintegros: [{ medio: 'efectivo', importe: neto.toFixed(2), estado: 'pendiente', sugerido: true, motivoExcepcion: '' }],
    p_entregas: [],
    p_fotos: [],
  });
  expect(aceptada.error).toBeNull();
});

test('dos claves distintas no devuelven la misma unidad y una prenda revendida se puede devolver otra vez', async () => {
  const { bruno, piezas } = await alta(1);
  await abrirCajaBeta(bruno);
  const venta = await vender(bruno, piezas);
  const detalle = await bruno.rpc('venta_para_devolucion', { p_venta: venta.id });
  const neto = Number(detalle.data.items[0].neto);
  const [primera, segunda] = await Promise.all([
    devolver(bruno, venta.id, piezas[0].id, 'en_stock', neto),
    devolver(bruno, venta.id, piezas[0].id, 'en_stock', neto),
  ]);
  const exitos = [primera, segunda].filter((item) => !item.error);
  const fallas = [primera, segunda].filter((item) => item.error);
  expect(exitos).toHaveLength(1);
  expect(fallas).toHaveLength(1);

  const reventa = await vender(bruno, piezas);
  const otra = await devolver(bruno, reventa.id, piezas[0].id, 'en_stock', Number(piezas[0].precio_venta));
  expect(otra.error).toBeNull();
});

test('la pantalla de devoluciones abre en escritorio y en celular', async ({ page }) => {
  const { bruno, piezas } = await alta(1);
  await abrirCajaBeta(bruno);
  const venta = await vender(bruno, piezas);
  await ingresar(page, 'bruno.beta@tienda-stock.test');
  await page.goto('/app/devoluciones');
  await expect(page.getByRole('heading', { name: 'Devoluciones' })).toBeVisible();
  await page.goto(`/app/devoluciones/venta/${venta.id}?codigo=${piezas[0].codigo}`);
  await expect(page.getByRole('heading', { name: /Venta / })).toBeVisible();
  await expect(page.getByText(`#${piezas[0].codigo}`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirmar operación' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/app/devoluciones/venta/${venta.id}`));
  await mkdir(capturas, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: path.join(capturas, 'devoluciones-escritorio.png'), fullPage: true });
  await page.setViewportSize({ width: 412, height: 915 });
  await page.screenshot({ path: path.join(capturas, 'devoluciones-412.png'), fullPage: true });
  await page.setViewportSize({ width: 915, height: 412 });
  await page.screenshot({ path: path.join(capturas, 'devoluciones-horizontal.png'), fullPage: true });
  const pieza = await clienteAdmin().from('piezas').select('estado').eq('id', piezas[0].id).single();
  expect(pieza.data?.estado).toBe('vendido');
});
