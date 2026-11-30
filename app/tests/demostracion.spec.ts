import { expect, test, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { ingresar } from './soporte';

const capturas = path.join(process.cwd(), '..', 'evidencias', 'laboratorio', 'capturas');

async function capturar(page: Page, nombre: string) {
  await mkdir(capturas, { recursive: true });
  await page.screenshot({ path: path.join(capturas, `${nombre}.png`), fullPage: true });
}

async function sinDesborde(page: Page) {
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desborde).toBeLessThanOrEqual(1);
}

test('la demostración fotográfica se ve en el panel, el inventario y la ficha', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await expect(page.getByRole('img', { name: 'Remera rayada' }).first()).toBeVisible();
  await capturar(page, 'dashboard-demostracion');

  await page.goto('/app/stock');
  await expect(page.getByRole('heading', { name: 'Inventario' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Jean clásico' }).first()).toBeVisible();
  await sinDesborde(page);
  await capturar(page, 'inventario-escritorio');

  await page.goto('/app/ingreso');
  await expect(page.getByText('Tomar foto')).toBeVisible();
  await expect(page.getByLabel('Galería')).toBeVisible();
  await sinDesborde(page);
  await capturar(page, 'ingreso-escritorio');

  await page.getByRole('link', { name: 'Stock' }).click();
  await page.getByRole('link', { name: 'Remera blanca' }).first().click();
  await expect(page.getByRole('heading', { name: 'Remera blanca' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Remera blanca' })).toBeVisible();
  await capturar(page, 'ficha-demostracion');

  for (const ancho of [390, 768, 1100]) {
    await page.setViewportSize({ width: ancho, height: 844 });
    await page.goto('/app/stock');
    await expect(page.getByRole('heading', { name: 'Inventario' })).toBeVisible();
    await sinDesborde(page);
    await page.goto('/app/ingreso');
    await expect(page.getByText('Tomar foto')).toBeVisible();
    await sinDesborde(page);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app/stock');
  await capturar(page, 'inventario-movil');
  await page.goto('/app/ingreso');
  await capturar(page, 'ingreso-movil');
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
  const desbordeMenu = await page.locator('#menu-tienda').evaluate((nav) => nav.scrollWidth - nav.clientWidth);
  expect(desbordeMenu).toBeLessThanOrEqual(1);
});
