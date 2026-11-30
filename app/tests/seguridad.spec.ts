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

test.describe.serial('ataques conocidos rechazados', () => {
  test.afterEach(async () => {
    await restaurar();
  });

  test('C1 queda cerrado: un empleado no puede convertirse en dueño', async () => {
    const { supabase, userId } = await sesion('nora.alfa@tienda-stock.test');
    await supabase.from('users').update({ rol: 'dueno' }).eq('id', userId);
    const admin = clienteAdmin();
    const { data } = await admin.from('users').select('rol').eq('id', userId).single();
    expect(data?.rol).toBe('empleado');
  });

  test('C2 queda cerrado: un miembro no puede eliminar su tienda', async () => {
    const { supabase } = await sesion('elena.alfa@tienda-stock.test');
    const { data: tienda, error: lectura } = await supabase
      .from('tenants')
      .select('id, nombre_local')
      .single();
    expect(lectura).toBeNull();
    expect(tienda?.nombre_local).toBe('Tienda Alfa');

    await supabase.from('tenants').delete().eq('id', tienda!.id);

    const admin = clienteAdmin();
    const { data: queda } = await admin.from('tenants').select('id').eq('nombre_local', 'Tienda Alfa');
    expect(queda).toHaveLength(1);
  });

  test('C3 queda cerrado: una venta no marca prendas de otra tienda', async () => {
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

    await supabase.from('venta_items').insert({
      venta_id: venta!.id,
      tenant_id: perfil!.tenant_id,
      pieza_id: piezaBeta!.id,
      precio_venta_momento: piezaBeta!.precio_venta,
      precio_compra_momento: piezaBeta!.precio_compra,
    });

    const { data: marcada } = await admin.from('piezas').select('estado').eq('id', piezaBeta!.id).single();
    expect(marcada?.estado).toBe('en_stock');
  });

  test('A6 queda cerrado: un empleado no puede modificar el CUIT', async () => {
    const { supabase } = await sesion('luis.alfa@tienda-stock.test');
    await supabase.from('tenant_privado').update({ cuit: '00-99999999-9' });
    const admin = clienteAdmin();
    const { data } = await admin
      .from('tenant_privado')
      .select('cuit, tenants!inner(nombre_local)')
      .eq('tenants.nombre_local', 'Tienda Alfa')
      .single();
    expect(data?.cuit).toBe('00-00000001-0');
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

test.describe.serial('operaciones legítimas y cierre de hallazgos', () => {
  test.afterEach(async () => {
    await restaurar();
  });

  test('C1 queda cerrado cuando el empleado no puede cambiar su rol', async () => {
    const { supabase, userId } = await sesion('nora.alfa@tienda-stock.test');
    await supabase.from('users').update({ rol: 'dueno' }).eq('id', userId);
    const admin = clienteAdmin();
    const { data } = await admin.from('users').select('rol').eq('id', userId).single();
    expect(data?.rol).toBe('empleado');
  });

  test('C2 queda cerrado cuando un miembro no puede eliminar su tienda', async () => {
    const { supabase } = await sesion('bruno.beta@tienda-stock.test');
    const { data: tienda } = await supabase.from('tenants').select('id').single();
    await supabase.from('tenants').delete().eq('id', tienda!.id);
    const admin = clienteAdmin();
    const { data } = await admin.from('tenants').select('id').eq('nombre_local', 'Tienda Beta');
    expect(data).toHaveLength(1);
  });

  test('C3 queda cerrado cuando una venta no altera prendas de otra tienda', async () => {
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
    const { supabase } = await sesion('teo.beta@tienda-stock.test');
    const { data: fiscal } = await supabase.from('tenant_privado').select('cuit');
    expect(fiscal ?? []).toEqual([]);
    await supabase.from('tenant_privado').update({ cuit: '00-88888888-8' });
    const admin = clienteAdmin();
    const { data } = await admin
      .from('tenant_privado')
      .select('cuit, tenants!inner(nombre_local)')
      .eq('tenants.nombre_local', 'Tienda Beta')
      .single();
    expect(data?.cuit).toBe('00-00000002-0');
  });

  test('el dueño conserva la edición fiscal y el empleado puede vender su propia prenda', async () => {
    const dueno = await sesion('elena.alfa@tienda-stock.test');
    const { error: errorCuit } = await dueno.supabase
      .from('tenant_privado')
      .update({ cuit: '00-00000001-9' })
      .eq('cuit', '00-00000001-0');
    expect(errorCuit).toBeNull();

    const admin = clienteAdmin();
    const { data: pieza } = await admin
      .from('piezas')
      .select('id, precio_venta, precio_compra, tenants!inner(nombre_local)')
      .eq('codigo', 1002)
      .eq('tenants.nombre_local', 'Tienda Alfa')
      .single();
    const empleada = await sesion('nora.alfa@tienda-stock.test');
    const { data: perfil } = await empleada.supabase
      .from('users')
      .select('tenant_id')
      .eq('id', empleada.userId)
      .single();
    const { data: venta, error: errorVenta } = await empleada.supabase
      .from('ventas')
      .insert({
        tenant_id: perfil!.tenant_id,
        vendedor_id: empleada.userId,
        subtotal: pieza!.precio_venta,
        total: pieza!.precio_venta,
        medio_pago: 'efectivo',
      })
      .select('id')
      .single();
    expect(errorVenta).toBeNull();
    const { error: errorItem } = await empleada.supabase.from('venta_items').insert({
      venta_id: venta!.id,
      tenant_id: perfil!.tenant_id,
      pieza_id: pieza!.id,
      precio_venta_momento: pieza!.precio_venta,
      precio_compra_momento: pieza!.precio_compra,
    });
    expect(errorItem).toBeNull();
    const { data: vendida } = await admin.from('piezas').select('estado').eq('id', pieza!.id).single();
    expect(vendida?.estado).toBe('vendido');

    const { data: config } = await empleada.supabase.from('tenant_config').select('tenant_id');
    expect(config ?? []).toEqual([]);
  });

  test.afterAll(async () => {
    await restaurar();
  });
});
