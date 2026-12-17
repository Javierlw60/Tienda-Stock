import { expect, test } from '@playwright/test';
import { ingresar } from './soporte';

function cajas(pdf: Buffer) {
  const texto = pdf.toString('latin1');
  return [...texto.matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map((marca) => ({
    ancho: Math.round(((Number(marca[3]) - Number(marca[1])) * 25.4) / 72),
    alto: Math.round(((Number(marca[4]) - Number(marca[2])) * 25.4) / 72),
  }));
}

test('las unidades 1071 a 1080 tienen etiquetas distintas e imprimibles', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/etiquetas');
  await expect(page.getByRole('heading', { name: 'Etiquetas' })).toBeVisible();
  await page.getByLabel('Lote').selectOption({ label: '15 de dic de 2026 · #1071 a #1080' });
  await expect(page.getByRole('checkbox')).toHaveCount(10);
  await page.getByRole('button', { name: 'Elegir visibles' }).click();

  const vista = page.locator('.no-imprimir .etiqueta');
  await expect(vista).toHaveCount(10);
  for (const codigo of [1071, 1072, 1073, 1074, 1075, 1076, 1077, 1078, 1079, 1080]) {
    await expect(vista.nth(codigo - 1071)).toContainText(String(codigo));
    await expect(vista.nth(codigo - 1071)).toContainText('XL');
    await expect(vista.nth(codigo - 1071)).toContainText('verde');
  }
  const dibujos = await vista.evaluateAll((etiquetas) => etiquetas.map((etiqueta) => etiqueta.querySelector('svg')?.innerHTML ?? ''));
  expect(new Set(dibujos).size).toBe(10);

  const individual = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
    margin: { top: '0', right: '0', bottom: '0', left: '0' },
  });
  const paginas = cajas(individual);
  expect(paginas.length).toBeGreaterThanOrEqual(10);
  expect(paginas.every((pagina) => pagina.ancho === 50 && pagina.alto === 30)).toBe(true);
  expect(individual.toString('latin1')).not.toContain('Dashboard');

  await page.getByRole('button', { name: 'Hoja A4' }).click();
  const hoja = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
    margin: { top: '0', right: '0', bottom: '0', left: '0' },
  });
  const a4 = cajas(hoja);
  expect(a4.length).toBeGreaterThan(0);
  expect(a4.every((pagina) => pagina.ancho === 210 && pagina.alto === 297)).toBe(true);

  for (const medida of [{ width: 1280, height: 800 }, { width: 412, height: 915 }, { width: 915, height: 412 }]) {
    await page.setViewportSize(medida);
    const desborda = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(desborda).toBe(false);
  }
});

test('el inventario abre la unidad exacta y la venta no descuenta al escanear', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/stock');
  const lector = page.getByRole('textbox', { name: 'Escanear o escribir el código' });
  await lector.fill('1071');
  await lector.press('Enter');
  await expect(page).toHaveURL(/\/app\/stock\/[0-9a-f-]{36}$/);
  await expect(page.getByText('#1071 · Ingreso')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Remera estampada' })).toBeVisible();

  await page.goto('/app/stock');
  await lector.fill('9999');
  await lector.press('Enter');
  await expect(page.getByRole('alert')).toContainText('no está en este comercio');
  await expect(page).toHaveURL(/\/app\/stock$/);

  await page.goto('/app/ventas');
  await expect(page.getByText('Caja abierta')).toBeVisible();
  const cobro = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Cobro' }) });
  const caja = page.getByRole('textbox', { name: 'Escanear o escribir el código' });
  await caja.fill('1000');
  await caja.press('Enter');
  await expect(cobro.getByText('Remera básica')).toBeVisible();
  await expect(cobro.getByText('#1000 · M · negro')).toBeVisible();
  await expect(cobro.getByText('Vestido')).toHaveCount(0);

  await caja.fill('1071');
  await caja.press('Enter');
  await expect(cobro.getByText('#1071 · XL · verde')).toBeVisible();
  await caja.fill('1071');
  await caja.press('Enter');
  await expect(page.getByRole('alert')).toContainText('ya está en el carrito');

  await caja.fill('1017');
  await caja.press('Enter');
  await expect(page.getByRole('alert')).toContainText('ya está vendida');

  await caja.fill('9999');
  await caja.press('Enter');
  await expect(page.getByRole('alert')).toContainText('no está en este comercio');

  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(cobro.getByText('#1071 · XL · verde')).toHaveCount(0);
});
