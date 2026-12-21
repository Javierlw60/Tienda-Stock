import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { clienteAdmin, ingresar } from './soporte';

const fotos = 'C:/Users/serme/Documents/Codex/2026-12-13/necesito-que-utilices-tu-navegador-en/outputs';

async function esperarSugerencias(page: import('@playwright/test').Page) {
  const listas = page.getByText('Sugerencias disponibles');
  const reintentar = page.getByRole('button', { name: 'Reintentar' });
  if (await reintentar.isVisible().catch(() => false)) await reintentar.click();
  try {
    await expect(listas).toBeVisible({ timeout: 4_000 });
  } catch {
    if (await reintentar.isVisible().catch(() => false)) await reintentar.click();
    await expect(listas).toBeVisible({ timeout: 8_000 });
  }
}

function archivo(relativo: string, nombre: string) {
  const buffer = readFileSync(path.join(fotos, relativo));
  const mime = buffer[0] === 0x89 ? 'image/png' : buffer[0] === 0xff ? 'image/jpeg' : 'image/webp';
  return { name: nombre, mimeType: mime, buffer };
}

test('el ingreso sugiere sin bloquear y no pisa lo escrito', async ({ page }) => {
  test.setTimeout(120_000);
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/ingreso');
  await expect(page.getByRole('heading', { name: 'Ingreso de mercadería' })).toBeVisible();
  await page.getByLabel('Nombre').fill('Nombre escrito a mano');
  await page.locator('input[type="file"]').nth(1).setInputFiles(archivo('Fase-2A13/16r.img', 'camisa.jpg'));
  await expect(page.getByText(/Identificando la prenda|Sugerencias disponibles|Se agotó el tiempo|está ocupado/)).toBeVisible();
  await page.getByLabel('Categoría').fill('categoria propia');
  await esperarSugerencias(page);
  await expect(page.getByRole('button', { name: 'Usar esta sugerencia' })).toHaveCount(3);
  await expect(page.getByText(/confianza|precisión/i)).toHaveCount(0);
  await page.getByRole('button', { name: 'Usar esta sugerencia' }).first().click();
  await expect(page.getByLabel('Nombre')).toHaveValue('Nombre escrito a mano');
  await expect(page.getByLabel('Categoría')).toHaveValue('categoria propia');
  await page.getByRole('button', { name: 'Omitir sugerencias' }).click();
  await expect(page.getByRole('button', { name: 'Usar esta sugerencia' })).toHaveCount(0);
  await page.getByLabel('Nombre').fill('');
  await page.getByLabel('Categoría').fill('');
  await page.locator('input[type="file"]').nth(1).setInputFiles(archivo('Fase-2A10-5/fotos/C4/original.webp', 'boxer.webp'));
  await esperarSugerencias(page);
  await page.getByRole('button', { name: 'Usar esta sugerencia' }).first().click();
  await expect(page.getByLabel('Nombre')).not.toHaveValue('');
  await page.screenshot({ path: '../evidencias/laboratorio/capturas/fase51-ingreso-1280.png', fullPage: true });
});

test('una sugerencia reemplaza a la anterior y no a lo escrito', async ({ page }) => {
  test.setTimeout(90_000);
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/ingreso');
  await page.locator('input[type="file"]').nth(1).setInputFiles(archivo('Fase-2A13/16r.img', 'camisa.jpg'));
  await esperarSugerencias(page);
  await page.getByRole('button', { name: 'Usar esta sugerencia' }).nth(0).click();
  const primera = await page.getByLabel('Nombre').inputValue();
  await page.getByRole('button', { name: 'Usar esta sugerencia' }).nth(1).click();
  const segunda = await page.getByLabel('Nombre').inputValue();
  expect(segunda).not.toBe(primera);
  await page.getByLabel('Nombre').fill('Queda escrito');
  await page.getByRole('button', { name: 'Usar esta sugerencia' }).nth(2).click();
  await expect(page.getByLabel('Nombre')).toHaveValue('Queda escrito');
  await page.getByRole('button', { name: 'Reemplazar lo que escribí' }).nth(2).click();
  await expect(page.getByLabel('Nombre')).not.toHaveValue('Queda escrito');
});

test('cambiar la foto olvida solo lo sugerido', async ({ page }) => {
  test.setTimeout(90_000);
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/ingreso');
  await page.getByLabel('Categoría').fill('categoria propia');
  await page.locator('input[type="file"]').nth(1).setInputFiles(archivo('Fase-2A13/17r.img', 'blusa.jpg'));
  await esperarSugerencias(page);
  await page.getByRole('button', { name: 'Usar esta sugerencia' }).first().click();
  const sugerido = await page.getByLabel('Nombre').inputValue();
  expect(sugerido).not.toBe('');
  await page.locator('input[type="file"]').nth(1).setInputFiles(archivo('Fase-2A13/38r.img', 'corpinio.jpg'));
  await expect(page.getByLabel('Nombre')).toHaveValue('');
  await expect(page.getByLabel('Categoría')).toHaveValue('categoria propia');
  await expect(page.getByLabel('Nombre')).toBeEditable();
});

test('cambiar la foto descarta la sugerencia anterior', async ({ page }) => {
  test.setTimeout(90_000);
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/ingreso');
  await page.locator('input[type="file"]').nth(1).setInputFiles(archivo('Fase-2A13/16r.img', 'camisa.jpg'));
  await page.locator('input[type="file"]').nth(1).setInputFiles(archivo('Fase-2A13/38r.img', 'corpinio.jpg'));
  await esperarSugerencias(page);
  const nombres = await page.locator('section').filter({ hasText: 'Asistente experimental' }).locator('p.font-medium').allTextContents();
  expect(nombres.join(' ')).not.toMatch(/Camisa/);
});

test('otro comercio no recibe el asistente', async ({ page }) => {
  await ingresar(page, 'bruno.beta@tienda-stock.test');
  await page.goto('/app/ingreso');
  await page.locator('input[type="file"]').nth(1).setInputFiles(archivo('Fase-2A13/16r.img', 'camisa.jpg'));
  await expect(page.getByText('Asistente experimental')).toHaveCount(0);
  const respuesta = await page.request.post('/api/asistente/sugerir', {
    headers: { 'Content-Type': 'application/octet-stream', 'X-Foto-Id': '11111111-1111-4111-8111-111111111111' },
    data: readFileSync(path.join(fotos, 'Fase-2A13/16r.img')),
  });
  expect(respuesta.status()).toBe(403);
});

test('el ingreso manual sigue si la foto no sirve para sugerir', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/ingreso');
  await page.getByLabel('Nombre').fill('Sigue editable');
  const respuesta = await page.request.post('/api/asistente/sugerir', {
    headers: { 'Content-Type': 'application/octet-stream', 'X-Foto-Id': '11111111-1111-4111-8111-111111111111' },
    data: Buffer.from('esto no es una foto'),
  });
  expect(respuesta.ok()).toBeTruthy();
  expect((await respuesta.json()).estado).toBe('foto_invalida');
  await expect(page.getByLabel('Nombre')).toHaveValue('Sigue editable');
  await expect(page.getByRole('button', { name: 'Guardar y cargar otra' })).toBeEnabled();
});

for (const vista of [
  { nombre: '360', width: 360, height: 800 },
  { nombre: '412', width: 412, height: 915 },
  { nombre: '915', width: 915, height: 412 },
]) {
  test(`el asistente se puede usar en ${vista.nombre}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: vista.width, height: vista.height });
    await ingresar(page, 'elena.alfa@tienda-stock.test');
    await page.goto('/app/ingreso');
    await page.locator('input[type="file"]').nth(1).setInputFiles(archivo('Fase-2A13/17r.img', 'blusa.jpg'));
    await esperarSugerencias(page);
    await expect(page.getByRole('button', { name: 'Usar esta sugerencia' }).first()).toBeVisible();
    await page.screenshot({ path: `../evidencias/laboratorio/capturas/fase51-${vista.nombre}.png`, fullPage: true });
  });
}

test('esta prueba no cambia las ventas ni la unidad 1071', async () => {
  const admin = clienteAdmin();
  const ventas = await admin.from('ventas').select('id', { count: 'exact', head: true });
  const unidad = await admin.from('piezas').select('estado').eq('codigo', 1071).maybeSingle();
  expect(ventas.count).toBe(7);
  expect(unidad.data?.estado).toBe('en_stock');
});
