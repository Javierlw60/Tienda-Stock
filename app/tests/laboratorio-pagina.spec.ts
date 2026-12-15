import { expect, test } from '@playwright/test';

const APP = process.env.LAB_APP_URL ?? 'http://127.0.0.1:3010';

test('el laboratorio se abre para el dueño y el ingreso sigue manual', async ({ page }) => {
  await page.goto(`${APP}/login`);
  await page.locator('input[type="email"]').fill('elena.alfa@tienda-stock.test');
  await page.locator('input[type="password"]').fill(process.env.LAB_PASSWORD ?? '');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/app$/);

  await page.goto(`${APP}/app/laboratorio`);
  await expect(page.getByRole('heading', { name: 'Reconocimiento visual' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Calibración/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Evaluación/ })).toBeVisible();
  await page.getByRole('button', { name: /Evaluación/ }).click();
  await expect(page.getByText('Conjunto apartado')).toBeVisible();
  await expect(page.getByText('No ingresa mercadería')).toBeVisible();

  await page.goto(`${APP}/app/ingreso`);
  await expect(page.getByText('El reconocimiento visual todavía no está conectado.')).toHaveCount(0);
  await expect(page.getByLabel('Modelo')).toBeVisible();
});
