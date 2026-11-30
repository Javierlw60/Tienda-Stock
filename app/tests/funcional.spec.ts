import { expect, test } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { bloquearDestinosAjenos, clienteAdmin, enlaceDeCorreo, ingresar, PASSWORD } from './soporte';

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
  await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  await expect(page).toHaveTitle('Tienda-Stock');
  await expect(page.getByRole('heading', { name: /Tu tienda, controlada/ })).toBeVisible();
  await capturar(page, 'landing');
});

test('el registro confirma por correo y no deja comercios duplicados', async ({ page }) => {
  const email = `registro.${Date.now()}@tienda-stock.test`;
  const local = `Tienda Registro ${Date.now()}`;
  await page.goto('/registro');
  await capturar(page, 'registro');
  const campos = page.locator('form input:visible');
  await campos.nth(0).fill(local);
  await campos.nth(1).fill('Rita');
  await campos.nth(2).fill('Registro');
  await campos.nth(3).fill(email);
  await campos.nth(4).fill(PASSWORD);
  await page.getByRole('button', { name: 'Crear mi tienda' }).click();
  await expect(page.getByRole('heading', { name: 'Revisá tu correo' })).toBeVisible();

  const admin = clienteAdmin();
  const antes = await admin.from('tenants').select('id', { count: 'exact', head: true }).eq('nombre_local', local);
  expect(antes.count ?? 0).toBe(0);

  await page.goto(await enlaceDeCorreo(email));
  await expect(page.getByRole('heading', { name: 'Datos del titular y del local' })).toBeVisible();
  const reintento = await page.request.post('/api/register/completar');
  expect(reintento.ok()).toBeTruthy();
  const despues = await admin.from('tenants').select('id', { count: 'exact', head: true }).eq('nombre_local', local);
  expect(despues.count).toBe(1);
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
  await page.locator('input[value="Tienda Alfa"]').fill('Tienda Alfa Temporal');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await expect(page.getByText('Paso 2 de 4')).toBeVisible();
  await page.reload();
  await expect(page.locator('input[value="Tienda Alfa Temporal"]')).toBeVisible();
  await page.locator('input[value="Tienda Alfa Temporal"]').fill('Tienda Alfa');
  await page.getByRole('button', { name: 'Guardar y continuar' }).click();
  await capturar(page, 'onboarding');
});

test('el dashboard recuperado sigue visible después de recargar', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.reload();
  await expect(page.getByRole('heading', { name: /Hola,/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Prendas en stock' })).toBeVisible();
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

test('el inventario muestra las prendas de la tienda', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/stock');
  await expect(page.getByRole('heading', { name: 'Inventario' })).toBeVisible();
  await expect(page.getByText('Remera básica').first()).toBeVisible();
  await expect(page.getByText('Vestido', { exact: true })).toHaveCount(0);
});

test('cerrar sesión impide volver al panel', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).toHaveURL('http://127.0.0.1:3000/');
  await page.goto('/app');
  await expect(page).toHaveURL(/\/login/);
});

test('un empleado no abre la gestión del dueño', async ({ page }) => {
  await ingresar(page, 'nora.alfa@tienda-stock.test');
  await expect(page.getByRole('link', { name: 'Empleados', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Configuración', exact: true })).toHaveCount(0);
  await page.goto('/app/empleados');
  await expect(page).toHaveURL(/\/app$/);
  await page.goto('/app/configuracion');
  await expect(page).toHaveURL(/\/app$/);
});

test('el dueño invita, edita y desactiva sin tocar su propia cuenta', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  const admin = clienteAdmin();
  const duena = await admin.from('users').select('id').eq('email', 'elena.alfa@tienda-stock.test').single();
  const propia = await page.request.patch('/api/employees', {
    data: { id: duena.data!.id, activo: false },
  });
  expect(propia.status()).toBe(400);

  await page.goto('/app/empleados');
  await page.getByPlaceholder('Nombre').fill('Rita');
  await page.getByPlaceholder('Apellido').fill('Nueva');
  await page.getByPlaceholder('Email').fill('rita.nueva@tienda-stock.test');
  await page.getByRole('button', { name: 'Invitar' }).click();
  await expect(page.getByText('rita.nueva@tienda-stock.test')).toBeVisible();
  await enlaceDeCorreo('rita.nueva@tienda-stock.test');

  const fila = page.locator('tr', { hasText: 'rita.nueva@tienda-stock.test' });
  await fila.getByRole('button', { name: 'Editar' }).click();
  await fila.locator('input').nth(1).fill('Actual');
  await fila.getByRole('button', { name: 'Guardar' }).click();
  await expect(fila.getByText('Rita Actual')).toBeVisible();
  await fila.getByRole('button', { name: 'Desactivar' }).click();
  await expect(fila.getByText('Inactivo')).toBeVisible();
});

test('un usuario desactivado no conserva la sesión', async ({ page }) => {
  const admin = clienteAdmin();
  const luis = await admin.from('users').select('id').eq('email', 'luis.alfa@tienda-stock.test').single();
  await admin.from('users').update({ activo: false }).eq('id', luis.data!.id);
  try {
    await page.goto('/login');
    await page.locator('input[type="email"]').fill('luis.alfa@tienda-stock.test');
    await page.locator('input[type="password"]').fill(PASSWORD);
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await expect(page).toHaveURL(/aviso=inactivo/);
  } finally {
    await admin.from('users').update({ activo: true }).eq('id', luis.data!.id);
  }
});

test('la recuperación de contraseña usa el correo local', async ({ page }) => {
  await page.goto('/recuperar');
  await page.locator('input[type="email"]').fill('bruno.beta@tienda-stock.test');
  await page.getByRole('button', { name: 'Enviar enlace' }).click();
  await expect(page.getByText('Si el correo está registrado')).toBeVisible();
  await page.goto(await enlaceDeCorreo('bruno.beta@tienda-stock.test'));
  await page.locator('input[type="password"]').fill('TiendaLab-Temporal-1');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page).toHaveURL(/\/app$/);
  const admin = clienteAdmin();
  const bruno = await admin.auth.admin.listUsers();
  const usuario = bruno.data.users.find((item) => item.email === 'bruno.beta@tienda-stock.test');
  await admin.auth.admin.updateUserById(usuario!.id, { password: PASSWORD });
});

test('el service worker no guarda sesiones ni rutas privadas', async ({ request }) => {
  const respuesta = await request.get('/sw.js');
  expect(respuesta.ok()).toBeTruthy();
  const texto = await respuesta.text();
  expect(texto).toContain("ruta.startsWith('/app')");
  expect(texto).toContain("ruta.startsWith('/api')");
  expect(texto).toContain("ruta.startsWith('/auth')");
  expect(texto).toContain('set-cookie');
});

test('capturas de escritorio y móvil', async ({ page }) => {
  const vistas = [
    ['escritorio', 1280, 800],
    ['movil', 390, 844],
  ] as const;
  for (const [nombre, ancho, alto] of vistas) {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto('/');
    await capturar(page, `landing-${nombre}`);
    await page.goto('/login');
    await capturar(page, `login-${nombre}`);
    await page.goto('/registro');
    await capturar(page, `registro-${nombre}`);
    await page.goto('/recuperar');
    await capturar(page, `recuperar-${nombre}`);
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await capturar(page, 'dashboard-escritorio');
  await page.goto('/app/empleados');
  await expect(page.getByRole('heading', { name: 'Empleados' })).toBeVisible();
  await expect(page.getByText('elena.alfa@tienda-stock.test')).toBeVisible();
  await capturar(page, 'empleados-escritorio');
  await page.goto('/app/stock');
  await capturar(page, 'stock-escritorio');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: /Hola,/ })).toBeVisible();
  await capturar(page, 'dashboard-movil');
  await page.goto('/app/stock');
  await capturar(page, 'stock-movil');
});
