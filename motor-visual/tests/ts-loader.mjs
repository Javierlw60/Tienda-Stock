/**
 * Loader mínimo para ejecutar los tests de Node contra el código TypeScript
 * canónico de src/ sin transpilar ni duplicar lógica.
 *
 * Node 22.18+ ejecuta archivos .ts nativamente (type stripping), pero los
 * imports internos de src/ van sin extensión (estilo bundler, para que la app
 * de Cursor los consuma igual). Este loader resuelve './x' → './x.ts'.
 *
 * Uso:  node --import ./tests/ts-loader.mjs tests/<suite>.mjs
 */

import { registerHooks } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

registerHooks({
  resolve(specifier, context, nextResolve) {
    const esRelativo = specifier.startsWith('./') || specifier.startsWith('../');
    const sinExtension = !/\.[A-Za-z0-9]+$/.test(specifier);
    if (esRelativo && sinExtension && context.parentURL) {
      const candidato = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(fileURLToPath(candidato))) {
        return nextResolve(candidato.href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});
