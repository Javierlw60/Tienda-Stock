import { expect, test } from '@playwright/test';
import { clienteAdmin } from './soporte';

test('dos altas simultáneas reciben códigos distintos', async () => {
  const admin = clienteAdmin();
  const { data: tienda, error: errorTienda } = await admin
    .from('tenants')
    .select('id')
    .eq('nombre_local', 'Tienda Alfa')
    .single();
  expect(errorTienda).toBeNull();

  const { data: anteriores } = await admin
    .from('piezas')
    .select('codigo')
    .eq('tenant_id', tienda!.id)
    .in('codigo', [1000, 1001, 1002]);
  expect(anteriores).toHaveLength(3);

  const alta = () =>
    admin
      .from('piezas')
      .insert({
        tenant_id: tienda!.id,
        categoria: 'remera',
        nombre_generico: 'Prueba concurrente',
        precio_compra: 1000,
        precio_venta: 1,
      })
      .select('id, codigo')
      .single();

  const [primera, segunda] = await Promise.all([alta(), alta()]);
  expect(primera.error).toBeNull();
  expect(segunda.error).toBeNull();
  expect(primera.data!.codigo).toBeGreaterThanOrEqual(1003);
  expect(segunda.data!.codigo).toBeGreaterThanOrEqual(1003);
  expect(primera.data!.codigo).not.toBe(segunda.data!.codigo);

  await admin.from('piezas').delete().in('id', [primera.data!.id, segunda.data!.id]);
  await admin.from('modelos').delete().eq('tenant_id', tienda!.id).eq('nombre', 'Prueba concurrente');
});
