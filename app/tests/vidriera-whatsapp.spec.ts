import { expect, test, type Browser } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { clienteAdmin, ingresar } from './soporte';
import { identificarPais, normalizarTelefono, presentarWhatsapp } from '../lib/vidriera/telefono';
import { textoConsulta } from '../lib/vidriera/texto';

const capturas = path.join(process.cwd(), '..', 'evidencias', 'laboratorio', 'capturas');
const NUMERO_AR = '5491112345678';
const VISIBLE_AR = '011 15-1234-5678';

test.describe.configure({ mode: 'serial' });

test('normaliza celulares de Argentina y de otros países', () => {
  const argentinos = [
    '11 1234 5678',
    '011 1234 5678',
    '011 15 1234 5678',
    '11 15 1234 5678',
    '+54 9 11 1234 5678',
    '5491112345678',
  ];
  for (const entrada of argentinos) {
    expect(normalizarTelefono(entrada, 'AR')).toMatchObject({ numero: NUMERO_AR, pais: 'AR' });
  }
  expect(normalizarTelefono('351 456 7890', 'AR')).toMatchObject({ numero: '5493514567890' });
  expect(normalizarTelefono('0351 15 456 7890', 'AR')).toMatchObject({ numero: '5493514567890' });
  expect(normalizarTelefono('223 456 7890', 'AR')).toMatchObject({ numero: '5492234567890' });
  expect(normalizarTelefono('261 456 7890', 'AR')).toMatchObject({ numero: '5492614567890' });
  expect(normalizarTelefono('341 456 7890', 'AR')).toMatchObject({ numero: '5493414567890' });

  expect(normalizarTelefono('94 123 456', 'UY')).toMatchObject({ numero: '59894123456' });
  expect(normalizarTelefono('+598 94 123 456', 'UY')).toMatchObject({ numero: '59894123456' });
  expect(normalizarTelefono('9 6123 4567', 'CL')).toMatchObject({ numero: '56961234567' });
  expect(normalizarTelefono('+56 9 6123 4567', 'CL')).toMatchObject({ numero: '56961234567' });
  expect(normalizarTelefono('981 456 789', 'PY')).toMatchObject({ numero: '595981456789' });
  expect(normalizarTelefono('+595 981 456 789', 'PY')).toMatchObject({ numero: '595981456789' });
  expect(normalizarTelefono('11 91234 5678', 'BR')).toMatchObject({ numero: '5511912345678' });
  expect(normalizarTelefono('+55 11 91234 5678', 'BR')).toMatchObject({ numero: '5511912345678' });
  expect(normalizarTelefono('612 345 678', 'ES')).toMatchObject({ numero: '34612345678' });
  expect(normalizarTelefono('+34 612 345 678', 'ES')).toMatchObject({ numero: '34612345678' });
  expect(normalizarTelefono('202 555 0123', 'US')).toMatchObject({ numero: '12025550123' });
  expect(normalizarTelefono('+1 202 555 0123', 'US')).toMatchObject({ numero: '12025550123' });

  expect(normalizarTelefono('+54 9 11 1234 5678', 'AR')).toMatchObject({ numero: NUMERO_AR });
  expect(normalizarTelefono('123', 'AR')).toHaveProperty('error');
  expect(normalizarTelefono('abc', 'AR')).toHaveProperty('error');
  expect(normalizarTelefono('+598 94 123 456', 'AR')).toMatchObject({ paisDetectado: 'UY' });
  expect(identificarPais(NUMERO_AR)).toBe('AR');
  expect(identificarPais('1199999999')).toBeNull();
  expect(presentarWhatsapp('', null)).toMatchObject({ pais: 'AR', elegido: true });
  expect(presentarWhatsapp('1199999999', null).elegido).toBe(false);
  expect(textoConsulta('Top', 'S', 'Chocolate')).toBe('Hola, consulto por Top, talle S, color Chocolate.');
});

test('guarda el WhatsApp, recuerda el país y no bloquea el botón', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await mkdir(capturas, { recursive: true });
  await page.setViewportSize({ width: 1280, height: 800 });
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  const admin = clienteAdmin();
  const { data: alfa } = await admin.from('tenants').select('id').eq('nombre_local', 'Tienda Alfa').single();
  const { data: beta } = await admin.from('tenants').select('id').eq('nombre_local', 'Tienda Beta').single();
  const { data: previo } = await admin.from('vidrieras').select('contacto, whatsapp, whatsapp_pais').eq('tenant_id', alfa!.id).single();
  const { data: betaPrevio } = await admin.from('vidrieras').select('whatsapp, whatsapp_pais').eq('tenant_id', beta!.id).maybeSingle();

  try {
    await page.goto('/app/vidriera');
    const slug = await page.getByLabel('Enlace público').inputValue();
    await page.getByRole('button', { name: 'País' }).click();
    await page.getByLabel('Buscar país o prefijo').fill('Chile');
    await page.getByRole('option', { name: /Chile/ }).click();
    await expect(page.getByText('+56', { exact: true }).first()).toBeVisible();

    await page.getByRole('button', { name: 'País' }).click();
    await page.getByLabel('Buscar país o prefijo').fill('54');
    await page.getByRole('option', { name: /Argentina/ }).click();
    await expect(page.getByRole('button', { name: 'País' })).toContainText('Argentina');

    await page.getByLabel('WhatsApp comercial').fill('123');
    await page.getByRole('button', { name: 'Guardar vidriera' }).click();
    await expect(page.getByRole('status')).toContainText('no es válido');
    await expect(page.getByRole('button', { name: 'Guardar vidriera' })).toBeEnabled();
    await expect(page.getByLabel('WhatsApp comercial')).toHaveValue('123');

    await page.getByLabel('WhatsApp comercial').fill('11 1234 5678');
    await page.getByRole('button', { name: 'Guardar vidriera' }).click();
    await expect(page.getByRole('button', { name: 'Guardar vidriera' })).toBeEnabled();
    await expect(page.getByRole('status')).toHaveText('Cambios guardados correctamente.');
    await expect(page.getByLabel('WhatsApp comercial')).toHaveValue(VISIBLE_AR);
    await expect(page.getByRole('button', { name: 'País' })).toContainText('+54');
    await page.screenshot({ path: path.join(capturas, 'fase513-whatsapp-1280.png'), fullPage: true });

    const { data: guardada } = await admin.from('vidrieras').select('whatsapp, whatsapp_pais').eq('tenant_id', alfa!.id).single();
    expect(guardada?.whatsapp).toBe(NUMERO_AR);
    expect(guardada?.whatsapp_pais).toBe('AR');

    const otra = await sesion(browser, 'elena.alfa@tienda-stock.test');
    await otra.goto('/app/vidriera');
    await expect(otra.getByLabel('WhatsApp comercial')).toHaveValue(VISIBLE_AR);
    await expect(otra.getByRole('button', { name: 'País' })).toContainText('Argentina');
    await otra.close();

    await page.goto(`/tienda/${slug}`);
    await expect(page.getByRole('link', { name: 'Escribir por WhatsApp' })).toHaveAttribute('href', new RegExp(`wa\\.me/${NUMERO_AR}`));

    await page.goto('/app/vidriera');
    await page.getByLabel('WhatsApp comercial').fill('+598 94 123 456');
    await page.getByRole('button', { name: 'Guardar vidriera' }).click();
    await expect(page.getByRole('status')).toContainText('Uruguay');
    await expect(page.getByRole('button', { name: 'Guardar vidriera' })).toBeEnabled();
    await page.getByRole('button', { name: 'Usar Uruguay' }).click();
    await page.getByRole('button', { name: 'Guardar vidriera' }).click();
    await expect(page.getByRole('status')).toHaveText('Cambios guardados correctamente.');
    const { data: uruguay } = await admin.from('vidrieras').select('whatsapp, whatsapp_pais').eq('tenant_id', alfa!.id).single();
    expect(uruguay?.whatsapp).toBe('59894123456');
    expect(uruguay?.whatsapp_pais).toBe('UY');

    const { data: betaDespues } = await admin.from('vidrieras').select('whatsapp, whatsapp_pais').eq('tenant_id', beta!.id).maybeSingle();
    expect(betaDespues?.whatsapp ?? null).toBe(betaPrevio?.whatsapp ?? null);
    expect(betaDespues?.whatsapp_pais ?? null).toBe(betaPrevio?.whatsapp_pais ?? null);

    const betaSesion = await sesion(browser, 'bruno.beta@tienda-stock.test');
    await betaSesion.goto('/app/vidriera');
    await expect(betaSesion.getByLabel('WhatsApp comercial')).not.toHaveValue(VISIBLE_AR);
    await expect(betaSesion.getByLabel('WhatsApp comercial')).not.toHaveValue('094 123 456');
    await betaSesion.close();
  } finally {
    if (alfa && previo) {
      await admin.from('vidrieras').update({
        contacto: previo.contacto,
        whatsapp: previo.whatsapp,
        whatsapp_pais: previo.whatsapp_pais,
      }).eq('tenant_id', alfa.id);
    }
  }
});

test('el selector de país entra en el celular', async ({ page }) => {
  await mkdir(capturas, { recursive: true });
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  for (const [ancho, alto, nombre] of [
    [412, 915, 'fase513-whatsapp-412x915.png'],
    [915, 412, 'fase513-whatsapp-915x412.png'],
  ] as const) {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.goto('/app/vidriera');
    await page.getByRole('button', { name: 'País' }).click();
    await expect(page.getByLabel('Buscar país o prefijo')).toBeVisible();
    await page.getByLabel('Buscar país o prefijo').fill('España');
    await expect(page.getByRole('option', { name: /España/ })).toBeVisible();
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(desborde).toBeLessThanOrEqual(1);
    await page.screenshot({ path: path.join(capturas, nombre), fullPage: true });
  }
});

async function sesion(browser: Browser, email: string) {
  const contexto = await browser.newContext();
  const pagina = await contexto.newPage();
  await ingresar(pagina, email);
  return pagina;
}
