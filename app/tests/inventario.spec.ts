import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { clienteAdmin, clienteAnon, ingresar, PASSWORD } from './soporte';

const capturas = path.join(process.cwd(), '..', 'evidencias', 'laboratorio', 'capturas');
const remera = path.join(process.cwd(), 'tests', 'archivos', 'remera-prueba.jpg');
const pantalon = path.join(process.cwd(), 'tests', 'archivos', 'pantalon-prueba.jpg');
const NOMBRES = ['Remera de prueba fase2', 'Pantalón de prueba fase2', 'Lote concurrente A', 'Lote concurrente B'];

async function capturar(page: Page, nombre: string) {
  await mkdir(capturas, { recursive: true });
  await page.screenshot({ path: path.join(capturas, `${nombre}.png`), fullPage: true });
}

async function limpiar() {
  const admin = clienteAdmin();
  const { data: tienda } = await admin.from('tenants').select('id').eq('nombre_local', 'Tienda Alfa').single();
  if (!tienda) return;
  const { data: piezas } = await admin.from('piezas').select('id, modelo_id').eq('tenant_id', tienda.id).in('nombre_generico', NOMBRES);
  const ids = (piezas ?? []).map((pieza) => pieza.id);
  const modelos = [...new Set((piezas ?? []).map((pieza) => pieza.modelo_id).filter(Boolean))];
  if (ids.length || modelos.length) {
    const { data: fotos } = await admin.from('fotografias').select('ruta, ruta_mini, modelo_id, pieza_id').eq('tenant_id', tienda.id);
    const rutas = (fotos ?? [])
      .filter((foto) => modelos.includes(foto.modelo_id) || (foto.pieza_id && ids.includes(foto.pieza_id)))
      .flatMap((foto) => [foto.ruta, foto.ruta_mini]);
    if (rutas.length) await admin.storage.from('prendas').remove(rutas);
  }
  if (ids.length) await admin.from('piezas').delete().in('id', ids);
  await admin.from('modelos').delete().eq('tenant_id', tienda.id).in('nombre', NOMBRES);
}

test.beforeAll(limpiar);
test.afterAll(limpiar);

test('dos ingresos simultáneos reciben códigos distintos', async () => {
  const supabase = clienteAnon();
  const { error } = await supabase.auth.signInWithPassword({
    email: 'elena.alfa@tienda-stock.test',
    password: PASSWORD,
  });
  expect(error).toBeNull();
  const alta = (nombre: string) =>
    supabase.rpc('ingresar_mercaderia', {
      p_clave: crypto.randomUUID(),
      p_modelo_id: null,
      p_nombre: nombre,
      p_categoria: 'remera',
      p_marca: '',
      p_descripcion: '',
      p_talle: 'M',
      p_color: 'negro',
      p_cantidad: 1,
      p_precio_compra: 1000,
      p_notas: '',
      p_ruta: null,
      p_ruta_mini: null,
      p_ancho: null,
      p_alto: null,
      p_bytes: null,
    });
  const [primera, segunda] = await Promise.all([alta('Lote concurrente A'), alta('Lote concurrente B')]);
  expect(primera.error).toBeNull();
  expect(segunda.error).toBeNull();
  const codigoA = primera.data.codigos[0] as number;
  const codigoB = segunda.data.codigos[0] as number;
  expect(codigoA).toBeGreaterThanOrEqual(1003);
  expect(codigoB).toBeGreaterThanOrEqual(1003);
  expect(codigoA).not.toBe(codigoB);
});

test('el ingreso crea unidades, variantes y fotos', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/ingreso');
  await expect(page.getByText('El reconocimiento visual todavía no está conectado.')).toHaveCount(0);
  await expect(page.getByLabel('Modelo')).toBeVisible();
  await capturar(page, 'ingreso-vacio');

  await page.getByLabel('Galería').setInputFiles(remera);
  await expect(page.getByAltText('Foto elegida, todavía sin guardar')).toBeVisible();
  await page.getByLabel('Nombre').fill('Remera de prueba fase2');
  await page.getByLabel('Categoría').fill('remera');
  await page.getByLabel('Color').fill('negro');
  await page.getByLabel('Talle').fill('M');
  await page.getByLabel('Cantidad').fill('2');
  await page.getByLabel('Costo').fill('8000');
  await capturar(page, 'ingreso-remera');
  await page.getByRole('button', { name: 'Guardar y cargar otra' }).click();
  await expect(page.getByText(/Ingresaste #/)).toBeVisible();

  await page.getByLabel('Modelo').selectOption({ label: 'Remera de prueba fase2' });
  await page.getByLabel('Galería').setInputFiles(pantalon);
  await page.getByLabel('Talle').fill('42');
  await page.getByLabel('Color').fill('azul');
  await page.getByLabel('Cantidad').fill('1');
  await page.getByLabel('Costo').fill('15000');
  await page.getByRole('button', { name: 'Guardar y cargar otra' }).click();
  await expect(page.getByText(/Ingresaste #/).last()).toBeVisible();

  const admin = clienteAdmin();
  const { data: modelos } = await admin.from('modelos').select('id').eq('nombre', 'Remera de prueba fase2');
  expect(modelos).toHaveLength(1);

  await page.goto('/app/stock');
  await expect(page.getByRole('heading', { name: 'Inventario' })).toBeVisible();
  await page.getByLabel('Buscar prendas, modelos o códigos').fill('Remera de prueba fase2');
  await expect(page.getByText('Remera de prueba fase2').first()).toBeVisible();
  await expect(page.getByRole('img', { name: 'Remera de prueba fase2' }).first()).toBeVisible();
  await capturar(page, 'inventario-fotos');
  await page.getByRole('button', { name: 'Tabla' }).click();
  await expect(page.getByRole('link', { name: 'Remera de prueba fase2' }).first()).toBeVisible();
  await capturar(page, 'inventario-tabla');

  await page.getByRole('link', { name: 'Remera de prueba fase2' }).first().click();
  await expect(page.getByRole('heading', { name: 'Remera de prueba fase2' })).toBeVisible();
  await expect(page.getByText('Variantes del modelo')).toBeVisible();
  await expect(page.getByLabel('Costo')).toBeVisible();
  await capturar(page, 'ficha-prenda');
  await page.getByLabel('Motivo del ajuste').fill('Faltante de prueba');
  await page.getByRole('button', { name: 'Registrar ajuste' }).click();
  await expect(page.getByText('Ajuste registrado.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Merma').first()).toBeVisible();
});

test('el inventario se puede usar en el celular', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/ingreso');
  await page.getByLabel('Galería').setInputFiles(remera);
  await capturar(page, 'ingreso-movil');
  await page.goto('/app/stock');
  await expect(page.getByRole('heading', { name: 'Inventario' })).toBeVisible();
  await capturar(page, 'inventario-movil');
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desborde).toBeLessThanOrEqual(1);
});

test('un empleado no ve costos ni fotos de otra tienda', async ({ page }) => {
  const admin = clienteAdmin();
  const { data: beta } = await admin.from('tenants').select('id').eq('nombre_local', 'Tienda Beta').single();
  const ajena = await admin.storage.from('prendas').upload(`${beta!.id}/ajena/ficha.webp`, Buffer.from('no-es-foto'), {
    contentType: 'image/webp',
    upsert: true,
  });
  expect(ajena.error).toBeNull();

  await ingresar(page, 'nora.alfa@tienda-stock.test');
  await page.goto('/app/ingreso');
  await expect(page.getByText('Coeficiente del local')).toHaveCount(0);
  await page.goto('/app/stock');
  await expect(page.getByText('Vestido', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Remera básica' }).first().click();
  await expect(page.getByLabel('Costo')).toHaveCount(0);

  const nora = clienteAnon();
  await nora.auth.signInWithPassword({ email: 'nora.alfa@tienda-stock.test', password: PASSWORD });
  const firmada = await nora.storage.from('prendas').createSignedUrl(`${beta!.id}/ajena/ficha.webp`, 60);
  expect(firmada.data?.signedUrl ?? null).toBeNull();
  await admin.storage.from('prendas').remove([`${beta!.id}/ajena/ficha.webp`]);
});
