import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertLabUrl } from './guard.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const appDir = path.join(repo, 'app');
export const envPath = path.join(appDir, '.env.lab');

export function leerEntornoLab() {
  let texto;
  try {
    texto = readFileSync(envPath, 'utf8');
  } catch {
    console.error('Falta app/.env.lab. Ejecutá scripts/laboratorio/iniciar.ps1 primero.');
    process.exit(1);
  }

  const env = {};
  for (const linea of texto.split(/\r?\n/)) {
    if (!linea || linea.startsWith('#')) continue;
    const corte = linea.indexOf('=');
    if (corte === -1) continue;
    env[linea.slice(0, corte)] = linea.slice(corte + 1);
  }

  assertLabUrl(env.NEXT_PUBLIC_SUPABASE_URL, 'NEXT_PUBLIC_SUPABASE_URL');
  if (!env.NEXT_PUBLIC_SUPABASE_ANON_KEY || !env.SUPABASE_SERVICE_ROLE_KEY) {
    console.error('app/.env.lab no tiene las claves locales del laboratorio. La operación se detiene.');
    process.exit(1);
  }
  if (!env.LAB_PASSWORD) {
    console.error('app/.env.lab no tiene LAB_PASSWORD. La operación se detiene.');
    process.exit(1);
  }
  return env;
}
