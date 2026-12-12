/**
 * Genera el motor para la demo del navegador DESDE el TypeScript canónico.
 *
 * No hay lógica copiada: este script solo quita tipos y ajusta los imports a
 * extensión .js para que el navegador cargue los módulos tal cual.
 *
 * Uso:  node motor-visual/scripts/build-demo.mjs
 * Salida: motor-visual/demo/motor/*.js  (regenerable, no editar a mano)
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripTypeScriptTypes } from 'node:module';

const BASE = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(BASE, 'src');
const OUT = join(BASE, 'demo', 'motor');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const archivos = readdirSync(SRC).filter((f) => f.endsWith('.ts'));
for (const archivo of archivos) {
  const codigo = readFileSync(join(SRC, archivo), 'utf8');
  // Los imports relativos sin extensión pasan a .js para el navegador.
  const reescrito = codigo.replace(
    /(from\s+['"])(\.{1,2}\/[^'"]+)(['"])/g,
    (_m, a, ruta, c) => `${a}${ruta.replace(/\.ts$/, '')}.js${c}`
  );
  const js = stripTypeScriptTypes(reescrito, { mode: 'strip' });
  const salida = join(OUT, basename(archivo).replace(/\.ts$/, '.js'));
  writeFileSync(salida, js, 'utf8');
  console.log(`demo/motor/${basename(salida)}`);
}
console.log(`\n${archivos.length} módulos generados desde src/ (no editar a mano).`);
