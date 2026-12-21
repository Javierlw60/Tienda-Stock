import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import {
  capacidadLibre,
  elegirOrientacion,
  medidasLibres,
  posicionEtiqueta,
  resolverHojaLibre,
  resolverPlantilla,
  type PlantillaEtiqueta,
} from '../lib/etiquetas/hoja';
import { ingresar } from './soporte';

const SALIDA = path.join(process.cwd(), '..', 'evidencias', 'laboratorio', 'pdfs');
const CAPTURAS = path.join(process.cwd(), '..', 'evidencias', 'laboratorio', 'capturas');
const PLANTILLA = 'Prueba 4.5.3 Alfa';

function cajas(pdf: Buffer) {
  const texto = pdf.toString('latin1');
  return [...texto.matchAll(/\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map((marca) => ({
    ancho: Math.round(((Number(marca[3]) - Number(marca[1])) * 25.4) / 72),
    alto: Math.round(((Number(marca[4]) - Number(marca[2])) * 25.4) / 72),
  }));
}

async function pdfDe(page: Page, nombre: string) {
  const pdf = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
    margin: { top: '0', right: '0', bottom: '0', left: '0' },
  });
  mkdirSync(SALIDA, { recursive: true });
  writeFileSync(path.join(SALIDA, nombre), pdf);
  return pdf;
}

async function abrirDetalles(page: Page, titulo: string) {
  const bloque = page.locator('details').filter({ hasText: titulo });
  const abierto = await bloque.evaluate((elemento) => (elemento as HTMLDetailsElement).open);
  if (!abierto) await bloque.locator('summary').click();
  return bloque;
}

async function abrirA4(page: Page) {
  await page.goto('/app/etiquetas');
  await expect(page.getByRole('heading', { name: 'Etiquetas' })).toBeVisible();
  await page.evaluate(() => localStorage.removeItem('tienda-stock-etiquetas'));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Etiquetas' })).toBeVisible();
  await page.getByRole('button', { name: 'A4', exact: true }).click();
}

async function elegirCantidad(page: Page, cantidad: number) {
  await page.getByRole('button', { name: 'Limpiar' }).click();
  const casillas = page.getByRole('checkbox');
  await expect(casillas.first()).toBeVisible();
  for (let indice = 0; indice < cantidad; indice += 1) {
    await casillas.nth(indice).check();
  }
}

async function medirImpresion(page: Page) {
  await page.emulateMedia({ media: 'print' });
  const medida = await page.evaluate(() => {
    const mm = (px: number) => (px * 25.4) / 96;
    const hojas = [...document.querySelectorAll('.solo-impresion .hoja')].map((hoja) => {
      const caja = hoja.getBoundingClientRect();
      const etiquetas = [...hoja.querySelectorAll('.etiqueta')].map((etiqueta) => {
        const rect = etiqueta.getBoundingClientRect();
        const svg = etiqueta.querySelector('svg');
        const barras = svg?.getBoundingClientRect();
        return {
          codigo: etiqueta.getAttribute('data-codigo'),
          x: mm(rect.left - caja.left),
          y: mm(rect.top - caja.top),
          ancho: mm(rect.width),
          alto: mm(rect.height),
          barras: barras ? { ancho: mm(barras.width), alto: mm(barras.height) } : null,
          dibujo: svg?.innerHTML ?? '',
        };
      });
      const troqueles = [...hoja.querySelectorAll('.marca-troquel')].map((marca) => {
        const rect = marca.getBoundingClientRect();
        return {
          x: mm(rect.left - caja.left),
          y: mm(rect.top - caja.top),
          ancho: mm(rect.width),
          alto: mm(rect.height),
        };
      });
      return {
        ancho: mm(caja.width),
        alto: mm(caja.height),
        etiquetas,
        troqueles,
      };
    });
    const termicas = [...document.querySelectorAll('.solo-impresion .pagina-termica')].map((pagina) => {
      const caja = pagina.getBoundingClientRect();
      return { ancho: mm(caja.width), alto: mm(caja.height), etiquetas: pagina.querySelectorAll('.etiqueta').length };
    });
    return { hojas, termicas, troquelesComerciales: document.querySelectorAll('.solo-impresion .marca-troquel').length };
  });
  await page.emulateMedia({ media: null });
  return medida;
}

function cerca(actual: number, esperado: number) {
  expect(Math.abs(actual - esperado)).toBeLessThan(0.6);
}

test('la hoja A4 recalcula orientación, capacidad y posiciones', async ({ page }) => {
  test.setTimeout(180_000);
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await abrirA4(page);
  await elegirCantidad(page, 40);

  await expect(page.getByText('3 columnas × 8 filas. Entran 24 etiquetas por hoja. Hacen falta 2 hojas.')).toBeVisible();
  const vertical = resolverHojaLibre('vertical', 50, 30, 8, 2);
  expect(vertical.columnas).toBe(3);
  expect(vertical.filas).toBe(8);
  expect(vertical.porHoja).toBe(24);
  expect(vertical.margenIzquierdo).toBe(28);
  expect(vertical.margenDerecho).toBe(28);
  expect(vertical.margenSuperior).toBe(21.5);
  expect(vertical.margenInferior).toBe(21.5);
  let impresion = await medirImpresion(page);
  expect(impresion.hojas).toHaveLength(2);
  expect(impresion.hojas[0].etiquetas).toHaveLength(24);
  expect(impresion.hojas[1].etiquetas).toHaveLength(16);
  cerca(impresion.hojas[0].ancho, 210);
  cerca(impresion.hojas[0].alto, 297);
  const primera = posicionEtiqueta(vertical, 0);
  const segunda = posicionEtiqueta(vertical, 1);
  cerca(impresion.hojas[0].etiquetas[0].x, primera.x);
  cerca(impresion.hojas[0].etiquetas[0].y, primera.y);
  cerca(impresion.hojas[0].etiquetas[1].x, segunda.x);
  cerca(impresion.hojas[0].etiquetas[0].ancho, 50);
  cerca(impresion.hojas[0].etiquetas[0].alto, 30);
  expect(impresion.troquelesComerciales).toBe(0);
  const codigos = impresion.hojas.flatMap((hoja) => hoja.etiquetas.map((etiqueta) => etiqueta.codigo));
  expect(new Set(codigos).size).toBe(40);
  expect(new Set(impresion.hojas[0].etiquetas.map((etiqueta) => etiqueta.dibujo)).size).toBe(24);

  await page.getByRole('button', { name: 'Horizontal', exact: true }).click();
  await expect(page.getByText('5 columnas × 6 filas. Entran 30 etiquetas por hoja. Hacen falta 2 hojas.')).toBeVisible();
  const horizontal = resolverHojaLibre('horizontal', 50, 30, 8, 2);
  expect(horizontal.porHoja).toBe(30);
  impresion = await medirImpresion(page);
  expect(impresion.hojas).toHaveLength(2);
  expect(impresion.hojas[0].etiquetas).toHaveLength(30);
  expect(impresion.hojas[1].etiquetas).toHaveLength(10);
  cerca(impresion.hojas[0].ancho, 297);
  cerca(impresion.hojas[0].alto, 210);
  expect(horizontal.margenIzquierdo).toBe(19.5);
  expect(horizontal.margenDerecho).toBe(19.5);
  expect(horizontal.margenSuperior).toBe(10);
  expect(horizontal.margenInferior).toBe(10);
  cerca(impresion.hojas[0].etiquetas[0].x, 19.5);
  cerca(impresion.hojas[0].etiquetas[0].y, 10);
  const ultimaHorizontal = impresion.hojas[0].etiquetas[29];
  cerca(297 - (ultimaHorizontal.x + ultimaHorizontal.ancho), 19.5);
  cerca(210 - (ultimaHorizontal.y + ultimaHorizontal.alto), 10);
  for (const etiqueta of impresion.hojas[0].etiquetas) {
    const giradaX = 297 - etiqueta.x - etiqueta.ancho;
    const giradaY = 210 - etiqueta.y - etiqueta.alto;
    const pareja = impresion.hojas[0].etiquetas.some((otra) => Math.abs(otra.x - giradaX) < 0.6 && Math.abs(otra.y - giradaY) < 0.6);
    expect(pareja).toBe(true);
  }

  await page.getByRole('button', { name: 'Automática', exact: true }).click();
  await expect(page.getByText('5 columnas × 6 filas. Entran 30 etiquetas por hoja. Hacen falta 2 hojas. Orientación horizontal, elegida automáticamente.')).toBeVisible();
  expect(elegirOrientacion('automatica', 50, 30, 8, 2)).toBe('horizontal');

  const avanzadas = await abrirDetalles(page, 'Opciones avanzadas');
  await avanzadas.getByLabel('Ancho (mm)').fill('90');
  await avanzadas.getByLabel('Alto (mm)').fill('50');
  await expect(page.getByText(/Orientación vertical, elegida automáticamente/)).toBeVisible();
  const verticalGrande = capacidadLibre(medidasLibres('vertical', 90, 50, 8, 2));
  const horizontalGrande = capacidadLibre(medidasLibres('horizontal', 90, 50, 8, 2));
  expect(verticalGrande.porHoja).toBeGreaterThan(horizontalGrande.porHoja);
  await expect(page.getByText(`${verticalGrande.columnas} columnas × ${verticalGrande.filas} filas. Entran ${verticalGrande.porHoja} etiquetas por hoja.`)).toBeVisible();

  await avanzadas.getByLabel('Ancho (mm)').fill('50');
  await avanzadas.getByLabel('Alto (mm)').fill('30');
  await avanzadas.getByLabel('Margen mínimo (mm)').fill('5');
  await avanzadas.getByLabel('Separación (mm)').fill('0');
  await page.getByRole('button', { name: 'Vertical', exact: true }).click();
  const margenCinco = resolverHojaLibre('vertical', 50, 30, 5, 0);
  await expect(page.getByText(`${margenCinco.columnas} columnas × ${margenCinco.filas} filas. Entran ${margenCinco.porHoja} etiquetas por hoja.`)).toBeVisible();
  impresion = await medirImpresion(page);
  cerca(impresion.hojas[0].etiquetas[0].x, margenCinco.margenIzquierdo);
  cerca(impresion.hojas[0].etiquetas[1].x, margenCinco.margenIzquierdo + 50);
  expect(margenCinco.margenIzquierdo).toBeGreaterThanOrEqual(5);
  expect(margenCinco.margenIzquierdo).toBe(margenCinco.margenDerecho);

  await avanzadas.getByLabel('Margen mínimo (mm)').fill('8');
  await avanzadas.getByLabel('Separación (mm)').fill('2');
  await page.getByRole('button', { name: 'Vertical', exact: true }).click();

  for (const cantidad of [1, 10, 24, 25, 30, 31, 40]) {
    await elegirCantidad(page, cantidad);
    const hojas = Math.ceil(cantidad / 24);
    await expect(page.getByText(`Hacen falta ${hojas} ${hojas === 1 ? 'hoja' : 'hojas'}.`)).toBeVisible();
    impresion = await medirImpresion(page);
    expect(impresion.hojas).toHaveLength(hojas);
    expect(impresion.hojas.reduce((suma, hoja) => suma + hoja.etiquetas.length, 0)).toBe(cantidad);
    expect(impresion.hojas.every((hoja) => hoja.etiquetas.length > 0)).toBe(true);
  }

  await elegirCantidad(page, 25);
  impresion = await medirImpresion(page);
  expect(impresion.hojas).toHaveLength(2);
  expect(impresion.hojas[1].etiquetas).toHaveLength(1);
  cerca(impresion.hojas[1].etiquetas[0].x, 28);
  cerca(impresion.hojas[1].etiquetas[0].y, 21.5);

  await elegirCantidad(page, 10);
  await page.evaluate(() => { window.print = () => undefined; });
  const comercial = await pdfDe(page, 'fase454-a4-vertical-10.pdf');
  expect(cajas(comercial)).toEqual([{ ancho: 210, alto: 297 }]);
  expect(comercial.toString('latin1')).not.toContain('Referencia para imprenta');

  await page.getByRole('button', { name: 'Hoja de referencia' }).click();
  impresion = await medirImpresion(page);
  const referencia = await pdfDe(page, 'fase454-referencia-vertical.pdf');
  expect(cajas(referencia)).toEqual([{ ancho: 210, alto: 297 }]);
  expect(impresion.hojas).toHaveLength(1);
  expect(impresion.hojas[0].troqueles).toHaveLength(24);
  expect(impresion.hojas[0].etiquetas).toHaveLength(0);
  cerca(impresion.hojas[0].troqueles[0].x, 28);
  cerca(impresion.hojas[0].troqueles[0].y, 21.5);
  cerca(impresion.hojas[0].troqueles[0].ancho, 50);
  cerca(impresion.hojas[0].troqueles[0].alto, 30);
  await page.getByRole('button', { name: 'Imprimir', exact: true }).last().click();

  await page.getByRole('button', { name: 'Horizontal', exact: true }).click();
  await elegirCantidad(page, 30);
  await page.evaluate(() => { window.print = () => undefined; });
  const horizontalPdf = await pdfDe(page, 'fase454-a4-horizontal-30.pdf');
  expect(cajas(horizontalPdf)).toEqual([{ ancho: 297, alto: 210 }]);
  await page.getByRole('button', { name: 'Hoja de referencia' }).click();
  const referenciaHorizontal = await pdfDe(page, 'fase454-referencia-horizontal.pdf');
  expect(cajas(referenciaHorizontal)).toEqual([{ ancho: 297, alto: 210 }]);
  await page.getByRole('button', { name: 'Imprimir', exact: true }).last().click();

  await page.getByRole('button', { name: 'Vertical', exact: true }).click();
  await elegirCantidad(page, 1);
  impresion = await medirImpresion(page);
  expect(impresion.hojas).toHaveLength(1);
  expect(impresion.hojas[0].etiquetas).toHaveLength(1);
  cerca(impresion.hojas[0].etiquetas[0].x, 28);
  cerca(impresion.hojas[0].etiquetas[0].y, 21.5);
  const verticalPdf = await pdfDe(page, 'fase454-a4-vertical-1.pdf');
  expect(cajas(verticalPdf)).toEqual([{ ancho: 210, alto: 297 }]);
});

test('la plantilla troquelada conserva coordenadas y queda aislada por comercio', async ({ page, browser }) => {
  test.setTimeout(180_000);
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await abrirA4(page);
  await page.getByLabel('Plantilla troquelada').selectOption({ label: 'Hoja libre' });
  const formulario = await abrirDetalles(page, 'Crear o editar plantilla');
  await formulario.getByLabel('Nombre').fill(PLANTILLA);
  await formulario.getByLabel('Orientación del papel').selectOption('vertical');
  await formulario.getByLabel('Ancho (mm)').fill('50');
  await formulario.getByLabel('Alto (mm)').fill('30');
  await formulario.getByLabel('Centrar distribución').uncheck();
  await formulario.getByLabel('Margen superior').fill('12');
  await formulario.getByLabel('Margen inferior').fill('12');
  await formulario.getByLabel('Margen izquierdo').fill('10');
  await formulario.getByLabel('Margen derecho').fill('10');
  await formulario.getByLabel('Separación horizontal').fill('3');
  await formulario.getByLabel('Separación vertical').fill('4');
  await formulario.getByLabel('Filas').fill('7');
  await formulario.getByLabel('Columnas').fill('3');
  await formulario.getByRole('button', { name: 'Guardar plantilla' }).click();
  await expect(page.getByLabel('Plantilla troquelada')).toContainText(PLANTILLA);
  await expect(page.getByText('3 columnas × 7 filas. Entran 21 etiquetas por hoja.')).toBeVisible();

  const plantilla: PlantillaEtiqueta = {
    id: 'prueba',
    nombre: PLANTILLA,
    orientacion: 'vertical',
    ancho: 50,
    alto: 30,
    margenSuperior: 12,
    margenInferior: 12,
    margenIzquierdo: 10,
    margenDerecho: 10,
    separacionHorizontal: 3,
    separacionVertical: 4,
    filas: 7,
    columnas: 3,
  };
  const hoja = resolverPlantilla(plantilla);
  expect(hoja.entra).toBe(true);

  await elegirCantidad(page, 21);
  let impresion = await medirImpresion(page);
  expect(impresion.hojas).toHaveLength(1);
  expect(impresion.hojas[0].etiquetas).toHaveLength(21);
  cerca(impresion.hojas[0].etiquetas[0].x, 10);
  cerca(impresion.hojas[0].etiquetas[0].y, 12);
  cerca(impresion.hojas[0].etiquetas[1].x, 63);
  cerca(impresion.hojas[0].etiquetas[3].y, 46);

  await elegirCantidad(page, 5);
  await expect(page.getByText('Hacen falta 1 hoja.')).toBeVisible();
  impresion = await medirImpresion(page);
  expect(impresion.hojas).toHaveLength(1);
  expect(impresion.hojas[0].etiquetas).toHaveLength(5);
  cerca(impresion.hojas[0].etiquetas[0].x, posicionEtiqueta(hoja, 0).x);
  cerca(impresion.hojas[0].etiquetas[4].x, posicionEtiqueta(hoja, 4).x);
  cerca(impresion.hojas[0].etiquetas[4].y, posicionEtiqueta(hoja, 4).y);

  await page.reload();
  await expect(page.getByLabel('Plantilla troquelada')).toContainText(PLANTILLA);
  await page.getByLabel('Plantilla troquelada').selectOption({ label: PLANTILLA });
  await expect(page.getByText('3 columnas × 7 filas. Entran 21 etiquetas por hoja.')).toBeVisible();

  await abrirDetalles(page, 'Crear o editar plantilla');
  await formulario.getByLabel('Nombre').fill(`${PLANTILLA} editada`);
  await formulario.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByLabel('Plantilla troquelada')).toContainText(`${PLANTILLA} editada`);

  const beta = await browser.newPage();
  await ingresar(beta, 'bruno.beta@tienda-stock.test');
  await beta.goto('/app/etiquetas');
  await beta.getByRole('button', { name: 'A4', exact: true }).click();
  await expect(beta.getByLabel('Plantilla troquelada')).not.toContainText(PLANTILLA);
  await beta.close();

  await abrirDetalles(page, 'Crear o editar plantilla');
  await formulario.getByRole('button', { name: 'Eliminar plantilla' }).click();
  await expect(page.getByLabel('Plantilla troquelada')).not.toContainText(PLANTILLA);
});

test('una plantilla nueva puede centrarse y una parcial conserva las posiciones', async ({ page }) => {
  test.setTimeout(120_000);
  const nombre = 'Prueba 4.5.4 centrada';
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await abrirA4(page);
  await page.getByLabel('Plantilla troquelada').selectOption({ label: 'Hoja libre' });
  const formulario = await abrirDetalles(page, 'Crear o editar plantilla');
  await expect(formulario.getByLabel('Centrar distribución')).toBeChecked();
  await formulario.getByLabel('Nombre').fill(nombre);
  await formulario.getByLabel('Orientación del papel').selectOption('horizontal');
  await formulario.getByLabel('Ancho (mm)').fill('50');
  await formulario.getByLabel('Alto (mm)').fill('30');
  await formulario.getByLabel('Separación horizontal').fill('2');
  await formulario.getByLabel('Separación vertical').fill('2');
  await formulario.getByLabel('Filas').fill('6');
  await formulario.getByLabel('Columnas').fill('5');
  await expect(formulario.getByLabel('Margen izquierdo')).toHaveValue('19.5');
  await expect(formulario.getByLabel('Margen derecho')).toHaveValue('19.5');
  await expect(formulario.getByLabel('Margen superior')).toHaveValue('10');
  await expect(formulario.getByLabel('Margen inferior')).toHaveValue('10');
  await formulario.getByRole('button', { name: 'Guardar plantilla' }).click();
  await expect(page.getByText('5 columnas × 6 filas. Entran 30 etiquetas por hoja.')).toBeVisible();
  await expect(page.getByText('Márgenes 19.5/19.5 mm y 10/10 mm.')).toBeVisible();

  await elegirCantidad(page, 30);
  let impresion = await medirImpresion(page);
  expect(impresion.hojas[0].etiquetas).toHaveLength(30);
  cerca(impresion.hojas[0].etiquetas[0].x, 19.5);
  cerca(impresion.hojas[0].etiquetas[0].y, 10);

  await elegirCantidad(page, 10);
  impresion = await medirImpresion(page);
  expect(impresion.hojas).toHaveLength(1);
  expect(impresion.hojas[0].etiquetas).toHaveLength(10);
  cerca(impresion.hojas[0].etiquetas[0].x, 19.5);
  cerca(impresion.hojas[0].etiquetas[0].y, 10);
  cerca(impresion.hojas[0].etiquetas[9].x, 19.5 + 4 * 52);
  cerca(impresion.hojas[0].etiquetas[9].y, 10 + 32);

  await elegirCantidad(page, 1);
  impresion = await medirImpresion(page);
  cerca(impresion.hojas[0].etiquetas[0].x, 19.5);
  cerca(impresion.hojas[0].etiquetas[0].y, 10);

  await page.evaluate(() => { window.print = () => undefined; });
  await page.getByRole('button', { name: 'Hoja de referencia' }).click();
  const referencia = await medirImpresion(page);
  cerca(referencia.hojas[0].troqueles[0].x, 19.5);
  cerca(referencia.hojas[0].troqueles[0].y, 10);
  cerca(referencia.hojas[0].troqueles[29].x, 19.5 + 4 * 52);
  cerca(referencia.hojas[0].troqueles[29].y, 10 + 5 * 32);
  await page.evaluate(() => { window.print = () => undefined; });
  await page.getByRole('button', { name: 'Imprimir', exact: true }).last().click();

  await abrirDetalles(page, 'Crear o editar plantilla');
  await formulario.getByRole('button', { name: 'Eliminar plantilla' }).click();
  await expect(page.getByLabel('Plantilla troquelada')).not.toContainText(nombre);
});

test('la impresión térmica sigue en una etiqueta por página', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await page.goto('/app/etiquetas');
  await page.evaluate(() => localStorage.removeItem('tienda-stock-etiquetas'));
  await page.reload();
  await elegirCantidad(page, 2);
  await page.evaluate(() => { window.print = () => undefined; });

  for (const formato of [
    { boton: '50 × 30', ancho: 50, alto: 30, archivo: 'fase454-termica-50x30.pdf' },
    { boton: '60 × 40', ancho: 60, alto: 40, archivo: 'fase454-termica-60x40.pdf' },
    { boton: '40 × 60', ancho: 40, alto: 60, archivo: 'fase454-termica-40x60.pdf' },
  ]) {
    await page.getByRole('button', { name: formato.boton, exact: true }).click();
    await expect(page.getByRole('button', { name: 'Vertical', exact: true })).toHaveCount(0);
    const impresion = await medirImpresion(page);
    expect(impresion.termicas).toHaveLength(2);
    expect(impresion.termicas.every((pagina) => Math.abs(pagina.ancho - formato.ancho) < 0.6 && Math.abs(pagina.alto - formato.alto) < 0.6 && pagina.etiquetas === 1)).toBe(true);
    const pdf = await pdfDe(page, formato.archivo);
    const paginas = cajas(pdf);
    expect(paginas.length).toBeGreaterThanOrEqual(2);
    expect(paginas.every((pagina) => pagina.ancho === formato.ancho && pagina.alto === formato.alto)).toBe(true);
  }
});

test('etiquetas A4 no desborda en escritorio ni en celular', async ({ page }) => {
  await ingresar(page, 'elena.alfa@tienda-stock.test');
  await abrirA4(page);
  await elegirCantidad(page, 10);
  mkdirSync(CAPTURAS, { recursive: true });

  for (const medida of [
    { width: 1280, height: 900, nombre: 'fase454-1280.png' },
    { width: 412, height: 915, nombre: 'fase454-412.png' },
    { width: 915, height: 412, nombre: 'fase454-915x412.png' },
  ]) {
    await page.setViewportSize(medida);
    if (medida.width < 768) {
      await page.getByRole('button', { name: 'Ver etiquetas' }).click();
    }
    await expect(page.getByRole('button', { name: 'Horizontal', exact: true })).toBeVisible();
    const desborda = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(desborda).toBe(false);
    await page.screenshot({ path: path.join(CAPTURAS, medida.nombre), fullPage: false });
  }

  await page.setViewportSize({ width: 1280, height: 900 });
  const columnas = await page.evaluate(() => {
    const listado = document.querySelector('.rejilla-etiquetas > div');
    const previa = document.querySelectorAll('.rejilla-etiquetas > div')[1];
    return {
      listado: listado ? getComputedStyle(listado).overflowY : '',
      previa: previa ? getComputedStyle(previa).overflowY : '',
    };
  });
  expect(columnas.listado).toBe('auto');
  expect(columnas.previa).toBe('auto');
});
