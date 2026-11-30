import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { bloquearDestinosAjenos, ingresar, PASSWORD } from './soporte';

const capturas = path.join(process.cwd(), '..', 'evidencias', 'laboratorio', 'capturas');

async function capturar(page: import('@playwright/test').Page, nombre: string) {
  await mkdir(capturas, { recursive: true });
  await page.screenshot({ path: path.join(capturas, `${nombre}.png`), fullPage: true });
}

test.beforeEach(async ({ page }) => {
  await bloquearDestinosAjenos(page);
});

test('la landing pública responde', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Tu tienda, controlada/ })).toBeVisible();
  await capturar(page, 'landing');
});

test('el registro crea una cuenta ficticia en el laboratorio', async ({ page }) => {
  const email = `registro.${Date.now()}@tienda-stock.test`;
  await page.goto('/registro');
  await capturar(page, 'registro');
  const campos = page.locator('form input');
  await campos.nth(0).fill('Tienda Registro Lab');
  await campos.nth(1).fill('Rita');
  await campos.nth(2).fill('Registro');
  await campos.nth(3).fill(email);
  await campos.nth(4).fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear mi tienda' }).click();
  await expect(page.getByRole('heading', { name: 'Cuenta creada' })).toBeVisible();
});

test('el login de la dueña de Alfa entra al dashboard', async ({ page }) => {
  await page.goto('/login');
  await capturar(page, 'login');
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await capturar(page, 'dashboard');
});

test('las rutas privadas redirigen a login sin sesión', async ({ page }) => {
  await page.goto('/app');
  await expect(page).toHaveURL(/\/login/);
  await page.goto('/onboarding');
  await expect(page).toHaveURL(/\/login/);
});

test('el onboarding muestra los datos persistidos de Tienda Alfa', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/onboarding');
  await expect(page.getByRole('heading', { name: 'Datos del titular y del local' })).toBeVisible();
  await expect(page.locator('input[value="Tienda Alfa"]')).toBeVisible();
  await expect(page.locator('input[value="Elena"]')).toBeVisible();
  await page.reload();
  await expect(page.locator('input[value="Tienda Alfa"]')).toBeVisible();
  await capturar(page, 'onboarding');
});

test('el dashboard recuperado sigue visible después de recargar', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ingreso de mercadería' })).toBeVisible();
});

test('la dueña de Alfa ve a sus empleados y no a los de Beta', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/empleados');
  await expect(page.getByRole('heading', { name: 'Empleados' })).toBeVisible();
  await expect(page.getByText('nora.alfa@tienda-stock.test')).toBeVisible();
  await expect(page.getByText('luis.alfa@tienda-stock.test')).toBeVisible();
  await expect(page.getByText('mara.beta@tienda-stock.test')).toHaveCount(0);
  await capturar(page, 'empleados');
});

test('la sesión de Beta queda separada de la de Alfa', async ({ browser }) => {
  const alfa = await browser.newContext();
  const beta = await browser.newContext();
  const paginaAlfa = await alfa.newPage();
  const paginaBeta = await beta.newPage();

  await ingresar(paginaAlfa, 'elena.alfa@tienda-stock.test');
  await ingresar(paginaBeta, 'bruno.beta@tienda-stock.test');

  await paginaAlfa.goto('/app/empleados');
  await paginaBeta.goto('/app/empleados');

  await expect(paginaAlfa.getByText('nora.alfa@tienda-stock.test')).toBeVisible();
  await expect(paginaAlfa.getByText('mara.beta@tienda-stock.test')).toHaveCount(0);
  await expect(paginaBeta.getByText('mara.beta@tienda-stock.test')).toBeVisible();
  await expect(paginaBeta.getByText('nora.alfa@tienda-stock.test')).toHaveCount(0);

  await alfa.close();
  await beta.close();
});

test('la pantalla de stock sigue en construcción', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/stock');
  await expect(page.getByText('Módulo en construcción')).toBeVisible();
});
