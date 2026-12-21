import { expect, test, type Browser, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { clienteAdmin, ingresar } from './soporte';
import { enlaceWhatsapp, normalizarWhatsapp } from '../lib/vidriera/texto';

const capturas = path.join(process.cwd(), '..', 'evidencias', 'laboratorio', 'capturas');
const remera = path.join(process.cwd(), 'tests', 'archivos', 'remera-prueba.jpg');
const NOMBRE_LISTO = 'Aislado vidriera 512';
const NOMBRE_STOCK = 'Aislado stock 512';
const CONTACTO = 'Contacto aislado 512';
const WHATSAPP = '5491100000512';

test.describe.configure({ mode: 'serial' });

test('normaliza un WhatsApp argentino sin ambigüedad', () => {
  expect(normalizarWhatsapp('')).toEqual({ numero: '' });
  expect(normalizarWhatsapp('54911 1234 5678')).toEqual({ numero: '5491112345678' });
  expect(normalizarWhatsapp('+54 9 11 1234-5678')).toEqual({ numero: '5491112345678' });
  expect(normalizarWhatsapp('011 15 1234-5678')).toEqual({ numero: '5491112345678' });
  expect(normalizarWhatsapp('11 15 1234 5678')).toEqual({ numero: '5491112345678' });
  expect(normalizarWhatsapp('+1 202 555 0123')).toEqual({ numero: '12025550123' });
  expect(normalizarWhatsapp('11 1234 5678')).toEqual({ numero: '1112345678' });
  expect(normalizarWhatsapp('abc')).toHaveProperty('error');
  expect(normalizarWhatsapp('12345')).toHaveProperty('error');
  expect(enlaceWhatsapp('5491112345678', 'Hola')).toBe('https://wa.me/5491112345678?text=Hola');
});

test('el guardado de la vidriera termina y se lee en otra sesión', async ({ page, browser }) => {
  test.setTimeout(90_000);
  await mkdir(capturas, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/vidriera');
  await expect(page.locator('html')).toHaveAttribute('lang', 'es-AR');
  const contacto = page.getByLabel('Contacto');
  const whatsapp = page.getByLabel('WhatsApp comercial');
  const originalContacto = await contacto.inputValue();
  const originalWhatsapp = await whatsapp.inputValue();
  const slug = await page.getByLabel('Enlace público').inputValue();

  try {
    await whatsapp.fill('12-345');
    await page.getByRole('button', { name: 'Guardar vidriera' }).click();
    await expect(page.getByRole('status')).toContainText('no se puede interpretar');
    await expect(page.getByRole('button', { name: 'Guardar vidriera' })).toBeEnabled();
    await expect(whatsapp).toHaveValue('12-345');

    await contacto.fill(CONTACTO);
    await whatsapp.fill('011 15 0000-0512');
    await page.getByRole('button', { name: 'Guardar vidriera' }).click();
    await expect(page.getByRole('button', { name: 'Guardar vidriera' })).toBeEnabled();
    await expect(page.getByRole('status')).toHaveText('Cambios guardados correctamente.');
    await expect(contacto).toHaveValue(CONTACTO);
    await expect(whatsapp).toHaveValue(WHATSAPP);
    await page.screenshot({ path: path.join(capturas, 'fase512-vidriera-1280.png'), fullPage: true });

    const otra = await sesion(browser);
    await otra.goto('/app/vidriera');
    await expect(otra.getByLabel('Contacto')).toHaveValue(CONTACTO);
    await expect(otra.getByLabel('WhatsApp comercial')).toHaveValue(WHATSAPP);

    await page.goto(`/tienda/${slug}`);
    await expect(page.getByText(CONTACTO)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Escribir por WhatsApp' })).toHaveAttribute('href', new RegExp(`wa\\.me/${WHATSAPP}`));
    await otra.close();
  } finally {
    await page.goto('/app/vidriera');
    await page.getByLabel('Contacto').fill(originalContacto);
    await page.getByLabel('WhatsApp comercial').fill(originalWhatsapp);
    await page.getByRole('button', { name: 'Guardar vidriera' }).click();
    await expect(page.getByRole('status')).toHaveText('Cambios guardados correctamente.');
    await expect(page.getByLabel('Contacto')).toHaveValue(originalContacto);
    await expect(page.getByLabel('WhatsApp comercial')).toHaveValue(originalWhatsapp);
  }
});

test('la vidriera se puede usar en vertical y horizontal', async ({ page }) => {
  await mkdir(capturas, { recursive: true });
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  for (const [ancho, alto, nombre] of [
    [412, 915, 'fase512-vidriera-412x915.png'],
    [915, 412, 'fase512-vidriera-915x412.png'],
  ] as const) {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto('/app/vidriera');
    await expect(page.getByRole('button', { name: 'Guardar vidriera' })).toBeVisible();
    await expect(page.getByText('Ejemplo: 54911 1234 5678.')).toBeVisible();
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(desborde).toBeLessThanOrEqual(1);
    await page.screenshot({ path: path.join(capturas, nombre), fullPage: true });
  }
});

test('mostrar en la vidriera deja el modelo listo y no autoriza otra variante', async ({ page }) => {
  test.setTimeout(120_000);
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  try {
    await ingresarPrenda(page, {
      nombre: NOMBRE_LISTO,
      color: 'verde',
      mostrar: true,
    });
    await expect(page.getByText('Quedó lista para la vidriera.')).toBeVisible();
    await page.getByRole('link', { name: 'Ver ficha' }).click();
    await expect(page.getByLabel('Preparación de vidriera')).toHaveValue('listo');

    await ingresarPrenda(page, {
      nombre: NOMBRE_LISTO,
      modelo: NOMBRE_LISTO,
      color: 'azul',
      mostrar: false,
    });
    await expect(page.getByText('Quedó lista para la vidriera.')).toHaveCount(0);

    await ingresarPrenda(page, {
      nombre: NOMBRE_STOCK,
      color: 'gris',
      mostrar: false,
    });
    await page.getByRole('link', { name: 'Ver ficha' }).click();
    await expect(page.getByLabel('Preparación de vidriera')).toHaveValue('borrador');

    const admin = clienteAdmin();
    const { data: listo } = await admin.from('modelos').select('id, estado_publicacion, oculto').eq('nombre', NOMBRE_LISTO).single();
    expect(listo?.estado_publicacion).toBe('listo');
    expect(listo?.oculto).toBe(false);
    const { data: fotos } = await admin.from('fotografias').select('id, publicar, pieza_id').eq('modelo_id', listo!.id);
    expect(fotos).toHaveLength(2);
    expect(fotos!.filter((foto) => foto.publicar)).toHaveLength(1);
    expect(new Set(fotos!.map((foto) => foto.pieza_id)).size).toBe(2);

    const { data: stock } = await admin.from('modelos').select('id, estado_publicacion').eq('nombre', NOMBRE_STOCK).single();
    expect(stock?.estado_publicacion).toBe('borrador');
    const { data: fotoStock } = await admin.from('fotografias').select('publicar').eq('modelo_id', stock!.id);
    expect(fotoStock).toHaveLength(1);
    expect(fotoStock![0].publicar).toBe(false);
  } finally {
    await limpiarAislados();
  }
});

test('los botones del visor conservan su texto', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/stock');
  await page.getByRole('button', { name: /Ampliar foto de / }).first().click();
  const dialogo = page.getByRole('dialog');
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toHaveAttribute('translate', 'no');
  for (const texto of ['Alejar', 'Tamaño real', 'Acercar', 'Cerrar foto']) {
    await expect(dialogo.getByRole('button', { name: texto })).toBeVisible();
  }
});

test('el laboratorio conserva las ventas, la unidad 1071 y las piezas', async () => {
  const admin = clienteAdmin();
  const { count: ventas } = await admin.from('ventas').select('id', { count: 'exact', head: true });
  const { count: piezas } = await admin.from('piezas').select('id', { count: 'exact', head: true });
  const { data: unidad } = await admin.from('piezas').select('estado').eq('codigo', 1071).single();
  const { count: cajas } = await admin.from('cajas').select('id', { count: 'exact', head: true }).eq('nombre', 'Caja principal');
  expect(ventas).toBe(7);
  expect(piezas).toBe(67);
  expect(unidad?.estado).toBe('en_stock');
  expect(cajas).toBe(2);
});

async function sesion(browser: Browser) {
  const contexto = await browser.newContext();
  const pagina = await contexto.newPage();
  await ingresar(pagina, 'elena.alfa@tienda-stock.test');
  return pagina;
}

async function ingresarPrenda(page: Page, datos: { nombre: string; color: string; mostrar: boolean; modelo?: string }) {
  await page.goto('/app/ingreso');
  await page.getByLabel('Galería').setInputFiles(remera);
  const usarOriginal = page.getByRole('button', { name: 'Usar original' });
  if (await usarOriginal.count()) await usarOriginal.click();
  if (datos.modelo) await page.getByLabel('Modelo').selectOption({ label: datos.modelo });
  else {
    await page.getByLabel('Nombre').fill(datos.nombre);
    await page.getByLabel('Categoría').fill('prueba');
  }
  await page.getByLabel('Color').fill(datos.color);
  await page.getByLabel('Talle').fill('U');
  await page.getByLabel('Costo').fill('1000');
  const mostrar = page.getByRole('checkbox', { name: 'Guardar y mostrar en la vidriera' });
  if (datos.mostrar) await mostrar.check();
  else await mostrar.uncheck();
  await page.getByRole('button', { name: 'Guardar y cargar otra' }).click();
  await expect(page.getByText(/Ingresaste #/)).toBeVisible();
}

async function limpiarAislados() {
  const admin = clienteAdmin();
  const { data: tienda } = await admin.from('tenants').select('id').eq('nombre_local', 'Tienda Alfa').single();
  if (!tienda) return;
  const nombres = [NOMBRE_LISTO, NOMBRE_STOCK];
  const { data: piezas } = await admin.from('piezas').select('id, modelo_id').eq('tenant_id', tienda.id).in('nombre_generico', nombres);
  const ids = (piezas ?? []).map((pieza) => pieza.id);
  const modelos = [...new Set((piezas ?? []).map((pieza) => pieza.modelo_id).filter(Boolean))];
  if (modelos.length) {
    const { data: fotos } = await admin.from('fotografias').select('ruta, ruta_mini').eq('tenant_id', tienda.id).in('modelo_id', modelos);
    const rutas = (fotos ?? []).flatMap((foto) => [foto.ruta, foto.ruta_mini]);
    if (rutas.length) await admin.storage.from('prendas').remove(rutas);
    await admin.from('fotografias').delete().eq('tenant_id', tienda.id).in('modelo_id', modelos);
  }
  if (ids.length) await admin.from('piezas').delete().in('id', ids);
  await admin.from('modelos').delete().eq('tenant_id', tienda.id).in('nombre', nombres);
}
