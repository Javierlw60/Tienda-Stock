import { defineConfig, devices } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

function entornoLab() {
  const archivo = path.join(process.cwd(), '.env.lab');
  let texto: string;
  try {
    texto = readFileSync(archivo, 'utf8');
  } catch {
    throw new Error('Playwright se detiene: falta app/.env.lab.');
  }

  const env: Record<string, string> = {};
  for (const linea of texto.split(/\r?\n/)) {
    if (!linea || linea.startsWith('#')) continue;
    const corte = linea.indexOf('=');
    if (corte === -1) continue;
    env[linea.slice(0, corte)] = linea.slice(corte + 1);
  }

  const url = env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const host = (() => {
    try {
      return new URL(url);
    } catch {
      return null;
    }
  })();
  const ajena = [':54321', ':54322', ':55431', ':55432', 'supabase.co', 'supabase.in'].some((marca) =>
    url.includes(marca)
  );
  if (!host || host.origin !== 'http://127.0.0.1:55441' || ajena) {
    throw new Error(
      'Playwright se detiene: la URL configurada no es el laboratorio local de Tienda-Stock.'
    );
  }
  return env;
}

const lab = entornoLab();
process.env.NEXT_PUBLIC_SUPABASE_URL = lab.NEXT_PUBLIC_SUPABASE_URL;
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = lab.NEXT_PUBLIC_SUPABASE_ANON_KEY;
process.env.SUPABASE_SERVICE_ROLE_KEY = lab.SUPABASE_SERVICE_ROLE_KEY;
process.env.LAB_PASSWORD = lab.LAB_PASSWORD;

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  outputDir: '../evidencias/laboratorio/resultados',
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: '../evidencias/laboratorio/reporte' }],
  ],
  use: {
    baseURL: 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
});
