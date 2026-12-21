import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { leerCuerpoAcotado, MAXIMO_CUERPO } from '../lib/asistente/cuerpo';
import { esperarDentroDelPlazo } from '../lib/asistente/plazo';
import { ingresar } from './soporte';

test('el plazo descarta una consulta lenta y conserva una rápida', async () => {
  const lenta = await esperarDentroDelPlazo(new Promise((resolver) => setTimeout(() => resolver('tarde'), 200)), 20);
  const rapida = await esperarDentroDelPlazo(Promise.resolve('a tiempo'), 200);
  expect(lenta).toBe('agotado');
  expect(rapida).toBe('a tiempo');
});

test('un cuerpo declarado o real por encima de 8 MiB se rechaza', async () => {
  const declarado = new Request('http://127.0.0.1/asistente', { method: 'POST', body: new Uint8Array([1]) });
  declarado.headers.set('content-length', String(MAXIMO_CUERPO + 1));
  expect(await leerCuerpoAcotado(declarado)).toBe('excede');

  const exceso = MAXIMO_CUERPO + 1024;
  let entregado = 0;
  const flujo = new ReadableStream({
    pull(control) {
      if (entregado >= exceso) {
        control.close();
        return;
      }
      const cantidad = Math.min(256 * 1024, exceso - entregado);
      control.enqueue(new Uint8Array(cantidad));
      entregado += cantidad;
    },
  });
  const real = new Request('http://127.0.0.1/asistente', { method: 'POST', body: flujo, duplex: 'half' } as RequestInit & { duplex: 'half' });
  expect(await leerCuerpoAcotado(real)).toBe('excede');
  expect(entregado).toBeLessThanOrEqual(MAXIMO_CUERPO + 256 * 1024);
});

test('el adaptador rechaza una foto demasiado grande', async ({ page }) => {
  test.setTimeout(60_000);
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  const respuesta = await page.request.post('/api/asistente/sugerir', {
    headers: { 'Content-Type': 'application/octet-stream', 'X-Foto-Id': '11111111-1111-4111-8111-111111111111' },
    data: Buffer.alloc(MAXIMO_CUERPO + 1, 1),
    timeout: 20_000,
  });
  expect(respuesta.ok()).toBeTruthy();
  expect((await respuesta.json()).estado).toBe('foto_invalida');
});

test('el trabajador disponible informa su estado después del calentamiento', async () => {
  const respuesta = await fetch('http://127.0.0.1:18768/estado');
  const cuerpo = (await respuesta.json()) as { estado?: string; listo?: boolean };
  expect(respuesta.ok).toBeTruthy();
  expect(cuerpo.estado === 'disponible' || cuerpo.estado === 'ocupado').toBeTruthy();
  expect(cuerpo).not.toHaveProperty('sugerencias');
});

test('la copia respeta orientación, proporción, JPEG y fondo blanco', async ({ page }) => {
  test.setTimeout(90_000);
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/ingreso');
  const transparente = await sharp({
    create: { width: 80, height: 80, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: await sharp({ create: { width: 20, height: 20, channels: 4, background: { r: 200, g: 20, b: 20, alpha: 1 } } }).png().toBuffer(), left: 30, top: 30 }])
    .png()
    .toBuffer();
  const ancha = await sharp({ create: { width: 2000, height: 1000, channels: 3, background: { r: 20, g: 40, b: 180 } } }).jpeg().toBuffer();
  const girada = await sharp({ create: { width: 30, height: 90, channels: 3, background: { r: 10, g: 140, b: 40 } } })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();

  const capturas: Buffer[] = [];
  await page.route('**/api/asistente/sugerir', async (route) => {
    capturas.push(route.request().postDataBuffer() ?? Buffer.alloc(0));
    await route.continue();
  });

  await page.locator('input[type="file"]').nth(1).setInputFiles({ name: 'transparente.png', mimeType: 'image/png', buffer: transparente });
  await expect(page.getByText(/Sugerencias disponibles|Se agotó el tiempo|no está disponible|está ocupado/)).toBeVisible({ timeout: 10_000 });
  await page.locator('input[type="file"]').nth(1).setInputFiles({ name: 'ancha.jpg', mimeType: 'image/jpeg', buffer: ancha });
  await expect(page.getByText(/Sugerencias disponibles|Se agotó el tiempo|no está disponible|está ocupado/)).toBeVisible({ timeout: 10_000 });
  await page.locator('input[type="file"]').nth(1).setInputFiles({ name: 'girada.jpg', mimeType: 'image/jpeg', buffer: girada });
  await expect(page.getByText(/Sugerencias disponibles|Se agotó el tiempo|no está disponible|está ocupado/)).toBeVisible({ timeout: 10_000 });

  expect(capturas.length).toBeGreaterThanOrEqual(3);
  const png = sharp(capturas[0]);
  const metaPng = await png.metadata();
  expect(metaPng.format).toBe('jpeg');
  const esquina = await png.extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer();
  expect(esquina[0]).toBeGreaterThan(245);
  expect(esquina[1]).toBeGreaterThan(245);
  expect(esquina[2]).toBeGreaterThan(245);

  const metaAncha = await sharp(capturas[1]).metadata();
  expect(Math.max(metaAncha.width ?? 0, metaAncha.height ?? 0)).toBeLessThanOrEqual(1400);
  expect((metaAncha.width ?? 1) / (metaAncha.height ?? 1)).toBeGreaterThan(1.9);
  expect((metaAncha.width ?? 1) / (metaAncha.height ?? 1)).toBeLessThan(2.1);

  const metaGiro = await sharp(capturas[2]).metadata();
  expect(metaGiro.width).toBe(90);
  expect(metaGiro.height).toBe(30);
});

test('la preparación lenta termina la identificación y deja el formulario editable', async ({ page }) => {
  test.setTimeout(60_000);
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.addInitScript(() => {
    const original = window.createImageBitmap.bind(window);
    window.createImageBitmap = ((...args: Parameters<typeof createImageBitmap>) =>
      new Promise((resolver, rechazar) => {
        setTimeout(() => original(...args).then(resolver, rechazar), 2200);
      })) as typeof createImageBitmap;
  });
  await page.goto('/app/ingreso');
  await page.getByLabel('Nombre').fill('Sigue manual');
  const foto = await sharp({ create: { width: 40, height: 30, channels: 3, background: { r: 80, g: 80, b: 80 } } }).jpeg().toBuffer();
  await page.locator('input[type="file"]').nth(1).setInputFiles({ name: 'lenta.jpg', mimeType: 'image/jpeg', buffer: foto });
  await expect(page.getByText('Se agotó el tiempo de la sugerencia.')).toBeVisible({ timeout: 4_000 });
  await page.waitForTimeout(800);
  await expect(page.getByText('Se agotó el tiempo de la sugerencia.')).toBeVisible();
  await expect(page.getByLabel('Nombre')).toHaveValue('Sigue manual');
  await expect(page.getByRole('button', { name: 'Guardar y cargar otra' })).toBeEnabled();
});
