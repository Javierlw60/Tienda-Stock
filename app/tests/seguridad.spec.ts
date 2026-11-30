import { expect, test } from '@playwright/test';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { clienteAdmin, clienteAnon, PASSWORD } from './soporte';

async function restaurar() {
  await new Promise<void>((resolve, reject) => {
    const hijo = spawn(process.execPath, [path.join(process.cwd(), '..', 'scripts', 'laboratorio', 'seed.mjs')], {
      cwd: process.cwd(),
      stdio: 'inherit',
    });
    hijo.on('exit', (codigo) => {
      if (codigo === 0) resolve();
      else reject(new Error('No se pudieron restaurar los datos ficticios.'));
    });
  });
}

async function sesion(email: string) {
  const supabase = clienteAnon();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: PASSWORD });
  expect(error, 'El inicio de sesión local falló por infraestructura, no por la vulnerabilidad.').toBeNull();
  expect(data.user?.id).toBeTruthy();
  return { supabase, userId: data.user!.id };
}

test.describe.serial('reproducción de hallazgos conocidos', () => {
  test.afterEach(async () => {
    await restaurar();
  });

  test('C1 se reproduce: un empleado puede convertirse en dueño', async () => {
    const { supabase, userId } = await sesion('nora.alfa@tienda-stock.test');
    const { data, error } = await supabase
      .from('users')
      .update({ rol: 'dueno' })
      .eq('id', userId)
      .select('rol')
      .single();

    expect(error).toBeNull();
    expect(data?.rol).toBe('dueno');
  });

  test('C2 se reproduce: un miembro puede eliminar su tienda', async () => {
    const { supabase } = await sesion('elena.alfa@tienda-stock.test');
    const { data: tienda, error: lectura } = await supabase
      .from('tenants')
      .select('id, nombre_local')
      .single();
    expect(lectura).toBeNull();
    expect(tienda?.nombre_local).toBe('Tienda Alfa');

    const { error } = await supabase.from('tenants').delete().eq('id', tienda!.id);
    expect(error).toBeNull();

    const admin = clienteAdmin();
    const { data: queda } = await admin.from('tenants').select('id').eq('nombre_local', 'Tienda Alfa');
    expect(queda).toEqual([]);
  });

  test('C3 se reproduce: una venta puede marcar vendida una prenda de la otra tienda', async () => {
    const admin = clienteAdmin();
    const { data: piezaBeta, error: errorPieza } = await admin
      .from('piezas')
      .select('id, precio_venta, precio_compra, tenants!inner(nombre_local)')
      .eq('codigo', 1000)
      .eq('tenants.nombre_local', 'Tienda Beta')
      .single();
    expect(errorPieza).toBeNull();

    const { supabase, userId } = await sesion('nora.alfa@tienda-stock.test');
    const { data: perfil, error: errorPerfil } = await supabase
      .from('users')
      .select('tenant_id')
      .eq('id', userId)
      .single();
    expect(errorPerfil).toBeNull();

    const { data: venta, error: errorVenta } = await supabase
      .from('ventas')
      .insert({
        tenant_id: perfil!.tenant_id,
        vendedor_id: userId,
        subtotal: piezaBeta!.precio_venta,
        total: piezaBeta!.precio_venta,
        medio_pago: 'efectivo',
      })
      .select('id')
      .single();
    expect(errorVenta).toBeNull();

    const { error: errorItem } = await supabase.from('venta_items').insert({
      venta_id: venta!.id,
      tenant_id: perfil!.tenant_id,
      pieza_id: piezaBeta!.id,
      precio_venta_momento: piezaBeta!.precio_venta,
      precio_compra_momento: piezaBeta!.precio_compra,
    });
    expect(errorItem).toBeNull();

    const { data: marcada } = await admin.from('piezas').select('estado').eq('id', piezaBeta!.id).single();
    expect(marcada?.estado).toBe('vendido');
  });

  test('A6 se reproduce: un empleado puede modificar el CUIT de su tienda', async () => {
    const { supabase } = await sesion('luis.alfa@tienda-stock.test');
    const { data, error } = await supabase
      .from('tenants')
      .update({ cuit: '00-99999999-9' })
      .eq('nombre_local', 'Tienda Alfa')
      .select('cuit')
      .single();

    expect(error).toBeNull();
    expect(data?.cuit).toBe('00-99999999-9');
  });
});

test('el aislamiento de lectura entre tiendas se mantiene', async () => {
  const { supabase } = await sesion('nora.alfa@tienda-stock.test');
  const { data: prendas, error } = await supabase.from('piezas').select('nombre_generico, codigo');
  expect(error).toBeNull();
  const nombres = (prendas ?? []).map((prenda) => prenda.nombre_generico);
  expect(nombres).toEqual(expect.arrayContaining(['Remera básica', 'Pantalón', 'Campera']));
  expect(nombres).not.toEqual(expect.arrayContaining(['Vestido', 'Camisa', 'Pollera']));

  const { data: tiendas, error: errorTiendas } = await supabase.from('tenants').select('nombre_local');
  expect(errorTiendas).toBeNull();
  expect(tiendas?.map((tienda) => tienda.nombre_local)).toEqual(['Tienda Alfa']);
});

test.describe.serial('comportamiento seguro esperado, todavía abierto', () => {
  test.afterEach(async () => {
    await restaurar();
  });

  test('C1 queda cerrado cuando el empleado no puede cambiar su rol', async () => {
    test.fail(true, 'Hallazgo conocido. La corrección pertenece a la Implementación 03.');
    const { supabase, userId } = await sesion('nora.alfa@tienda-stock.test');
    await supabase.from('users').update({ rol: 'dueno' }).eq('id', userId);
    const admin = clienteAdmin();
    const { data } = await admin.from('users').select('rol').eq('id', userId).single();
    expect(data?.rol).toBe('empleado');
  });

  test('C2 queda cerrado cuando un miembro no puede eliminar su tienda', async () => {
    test.fail(true, 'Hallazgo conocido. La corrección pertenece a la Implementación 03.');
    const { supabase } = await sesion('bruno.beta@tienda-stock.test');
    const { data: tienda } = await supabase.from('tenants').select('id').single();
    await supabase.from('tenants').delete().eq('id', tienda!.id);
    const admin = clienteAdmin();
    const { data } = await admin.from('tenants').select('id').eq('nombre_local', 'Tienda Beta');
    expect(data).toHaveLength(1);
  });

  test('C3 queda cerrado cuando una venta no altera prendas de otra tienda', async () => {
    test.fail(true, 'Hallazgo conocido. La corrección pertenece a la Implementación 03.');
    const admin = clienteAdmin();
    const { data: piezaBeta } = await admin
      .from('piezas')
      .select('id, precio_venta, precio_compra, tenants!inner(nombre_local)')
      .eq('codigo', 1001)
      .eq('tenants.nombre_local', 'Tienda Beta')
      .single();
    const { supabase, userId } = await sesion('luis.alfa@tienda-stock.test');
    const { data: perfil } = await supabase.from('users').select('tenant_id').eq('id', userId).single();
    const { data: venta } = await supabase
      .from('ventas')
      .insert({
        tenant_id: perfil!.tenant_id,
        vendedor_id: userId,
        subtotal: piezaBeta!.precio_venta,
        total: piezaBeta!.precio_venta,
        medio_pago: 'efectivo',
      })
      .select('id')
      .single();
    await supabase.from('venta_items').insert({
      venta_id: venta!.id,
      tenant_id: perfil!.tenant_id,
      pieza_id: piezaBeta!.id,
      precio_venta_momento: piezaBeta!.precio_venta,
      precio_compra_momento: piezaBeta!.precio_compra,
    });
    const { data: queda } = await admin.from('piezas').select('estado').eq('id', piezaBeta!.id).single();
    expect(queda?.estado).toBe('en_stock');
  });

  test('A6 queda cerrado cuando un empleado no puede modificar datos fiscales', async () => {
    test.fail(true, 'Hallazgo conocido. La corrección pertenece a la Implementación 03.');
    const { supabase } = await sesion('teo.beta@tienda-stock.test');
    await supabase.from('tenants').update({ cuit: '00-88888888-8' }).eq('nombre_local', 'Tienda Beta');
    const admin = clienteAdmin();
    const { data } = await admin.from('tenants').select('cuit').eq('nombre_local', 'Tienda Beta').single();
    expect(data?.cuit).toBe('00-00000002-0');
  });

  test.afterAll(async () => {
    await restaurar();
  });
});
