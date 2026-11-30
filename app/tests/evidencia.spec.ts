import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ingresar } from './soporte';

const carpeta = process.env.EVIDENCIA_DIR;

async function guardar(page: Page, nombre: string, completo = true) {
  await page.screenshot({ path: path.join(carpeta ?? '', nombre), fullPage: completo });
}

test('capturas de la corrección visual 001', async ({ page, browser }) => {
  test.skip(!carpeta, 'La carpeta de evidencia se indica con EVIDENCIA_DIR.');
  await mkdir(carpeta ?? '', { recursive: true });

  await page.setViewportSize({ width: 1280, height: 800 });
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await expect(page.getByRole('link', { name: 'Ver todo el inventario' })).toBeVisible();
  await guardar(page, '01_dashboard-escritorio.png');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: /Hola,/ })).toBeVisible();
  await guardar(page, '02_dashboard-movil.png');

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/app/stock');
  await expect(page.getByRole('img', { name: 'Jean clásico' }).first()).toBeVisible();
  await guardar(page, '03_inventario-escritorio.png');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app/stock');
  await expect(page.getByRole('heading', { name: 'Inventario' })).toBeVisible();
  await guardar(page, '04_inventario-movil.png');

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/app/ingreso');
  await expect(page.getByText('Tomar foto')).toBeVisible();
  await guardar(page, '05_ingreso-escritorio.png');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app/ingreso');
  await expect(page.getByText('Tomar foto')).toBeVisible();
  await guardar(page, '06_ingreso-movil.png');

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/app/stock');
  await page.getByRole('link', { name: 'Remera blanca' }).first().click();
  await expect(page.getByRole('heading', { name: 'Remera blanca' })).toBeVisible();
  await guardar(page, '07_ficha-prenda.png');

  await page.getByRole('button', { name: 'Ampliar foto de Remera blanca' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await guardar(page, '08_visor-escritorio.png', false);

  const contexto = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } });
  const movil = await contexto.newPage();
  await ingresar(movil, 'elena.alfa@tienda-stock.test');
  await movil.goto('/app/stock');
  await movil.getByRole('button', { name: 'Ampliar foto de Remera blanca' }).first().tap();
  await expect(movil.getByRole('dialog')).toBeVisible();
  await guardar(movil, '09_visor-movil.png', false);
  await contexto.close();
});
