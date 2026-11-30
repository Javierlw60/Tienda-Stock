import { expect, test } from '@playwright/test';
import { ingresar } from './soporte';

test('el visor amplia la foto de ficha sin abrir la prenda', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/stock');
  const mini = await page.getByRole('img', { name: 'Remera blanca' }).first().getAttribute('src');
  await page.getByRole('button', { name: 'Ampliar foto de Remera blanca' }).first().click();
  await expect(page).toHaveURL(/\/stock$/);
  const dialogo = page.getByRole('dialog', { name: 'Foto ampliada de Remera blanca' });
  await expect(dialogo).toBeVisible();
  const grande = await dialogo.getByRole('img').getAttribute('src');
  expect(grande).toBeTruthy();
  expect(grande).not.toBe(mini);
  await page.getByRole('button', { name: 'Acercar' }).click();
  await expect(dialogo.getByRole('img')).toHaveAttribute('style', /scale\(1\.5\)/);
  await page.keyboard.press('Escape');
  await expect(dialogo).toHaveCount(0);

  await page.getByRole('button', { name: 'Ampliar foto de Remera blanca' }).first().focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await page.getByRole('link', { name: 'Remera blanca' }).first().click();
  await expect(page.getByRole('heading', { name: 'Remera blanca' })).toBeVisible();
});

test('el visor se abre con un toque emulado', async ({ browser }) => {
  const contexto = await browser.newContext({ hasTouch: true, viewport: { width: 390, height: 844 } });
  const page = await contexto.newPage();
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/stock');
  await page.getByRole('button', { name: 'Ampliar foto de Remera blanca' }).first().tap();
  await expect(page.getByRole('dialog', { name: 'Foto ampliada de Remera blanca' })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar foto' }).tap();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await contexto.close();
});
