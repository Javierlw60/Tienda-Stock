import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

register('data:text/javascript,export async function resolve(specifier, context, next) { try { return await next(specifier, context); } catch (error) { if (specifier.startsWith(".") && !specifier.endsWith(".ts") && !specifier.endsWith(".tsx") && !specifier.endsWith(".js")) return next(specifier + ".ts", context); throw error; } }');

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { posicionesDeslizador, partirDosMedios, textoDesdeCentavos } = await import(
  pathToFileURL(path.join(raiz, 'app', 'lib', 'devoluciones', 'reparto-dos.ts')).href
);
const { pesosVisible } = await import(pathToFileURL(path.join(raiz, 'app', 'lib', 'ventas', 'dinero.ts')).href);

function assert(condicion, mensaje) {
  if (!condicion) throw new Error(mensaje);
}

const total = 3140000;
const cashDerecha = posicionesDeslizador(total, 'debito', 'efectivo');
assert(cashDerecha[0] === 0 && cashDerecha.at(-1) === total, 'Los extremos de 31400 no quedaron exactos');
assert(cashDerecha[1] - cashDerecha[0] === 10000, 'El deslizador no avanzó de a $100');
const partes = partirDosMedios(total, 1900000);
assert(textoDesdeCentavos(partes.primero) === '12400.00' && textoDesdeCentavos(partes.segundo) === '19000.00', 'No quedó 12400/19000');
assert(cashDerecha.includes(1900000) && cashDerecha.includes(1890000) && cashDerecha.includes(1880000), 'Faltaron los pasos del ejemplo');

const cashIzquierda = posicionesDeslizador(total, 'efectivo', 'debito');
assert(cashIzquierda.includes(total - 1240000), 'El efectivo a la izquierda no quedó en múltiplos de $100');

const conCentavos = posicionesDeslizador(3140050, 'efectivo', 'transferencia');
assert(conCentavos[0] === 0 && conCentavos.at(-1) === 3140050, 'El total con centavos perdió un extremo');
assert(conCentavos.includes(3140050 - 10000), 'El efectivo no quedó en múltiplo de $100 con complemento exacto');

const chico = posicionesDeslizador(5000, 'efectivo', 'debito');
assert(chico[0] === 0 && chico.at(-1) === 5000 && chico.includes(2500), 'Un importe menor a $100 no se pudo repartir');

assert(!/,00/.test(pesosVisible(31400)), 'La presentación visual mostró decimales innecesarios');
assert(/50/.test(pesosVisible('31400.50')), 'Los centavos reales no se mostraron');

console.log('REPARTO_UI_OK');
