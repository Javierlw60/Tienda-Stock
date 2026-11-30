import { expect, test, type Page } from '@playwright/test';
// Las capturas de esta etapa van a una carpeta numerada, no pisan las anteriores.
import { ingresar } from './soporte';

async function sinDesborde(page: Page) {
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(desborde).toBeLessThanOrEqual(1);
}

test('la demostración fotográfica se ve en el panel, el inventario y la ficha', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await expect(page.getByRole('img', { name: 'Remera beige estampada' }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Prendas en stock' })).toBeVisible();
  await expect(page.locator('table tbody tr')).toHaveCount(6);
  await expect(page.getByRole('link', { name: 'Ver todo el inventario' })).toBeVisible();
  await expect(page.getByText('Rango de códigos')).toBeVisible();

  await page.goto('/app/stock');
  await expect(page.getByRole('heading', { name: 'Inventario' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Jean clásico' }).first()).toBeVisible();
  await expect(page.getByText('Rotación normal')).toHaveCount(0);
  await expect(page.locator('p').filter({ hasText: 'Antigüedad breve' }).first()).toBeVisible();
  await sinDesborde(page);

  await page.goto('/app/ingreso');
  await expect(page.getByText('Tomar foto')).toBeVisible();
  await expect(page.getByLabel('Galería')).toBeVisible();
  await sinDesborde(page);

  await page.getByRole('link', { name: 'Stock' }).click();
  await page.getByRole('link', { name: 'Remera blanca' }).first().click();
  await expect(page.getByRole('heading', { name: 'Remera blanca' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Volver al inventario' }).first()).toBeVisible();
  await expect(page.getByRole('img', { name: 'Remera blanca' })).toBeVisible();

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
  await page.goto('/app/ingreso');
  await page.getByRole('button', { name: 'Abrir menú' }).click();
  await expect(page.getByRole('link', { name: 'Dashboard' })).toBeVisible();
  const desbordeMenu = await page.locator('#menu-tienda').evaluate((nav) => nav.scrollWidth - nav.clientWidth);
  expect(desbordeMenu).toBeLessThanOrEqual(1);
});
