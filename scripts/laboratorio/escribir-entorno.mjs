import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { appDir, envPath } from './entorno.mjs';
import { assertLabUrl } from './guard.mjs';

function valor(mapa, clave) {
  const bruto = mapa[clave];
  if (!bruto) return '';
  return bruto.replace(/^"|"$/g, '');
}

let salida;
try {
  salida = execFileSync('npx', ['supabase', 'status', '-o', 'env'], {
    cwd: appDir,
    encoding: 'utf8',
    shell: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
} catch {
  console.error('No se pudo leer el estado del laboratorio local. La operación se detiene.');
  process.exit(1);
}

const mapa = {};
for (const linea of salida.split(/\r?\n/)) {
  const corte = linea.indexOf('=');
  if (corte === -1) continue;
  mapa[linea.slice(0, corte)] = linea.slice(corte + 1);
}

const url = valor(mapa, 'API_URL');
assertLabUrl(url, 'API_URL');

const anon = valor(mapa, 'ANON_KEY');
const service = valor(mapa, 'SERVICE_ROLE_KEY');
if (!anon || !service) {
  console.error('El laboratorio local no entregó las claves esperadas. La operación se detiene.');
  process.exit(1);
}

const contenido = [
  '# Entorno exclusivo del laboratorio local. No versionar.',
  '# Generado por scripts/laboratorio/escribir-entorno.mjs.',
  `NEXT_PUBLIC_SUPABASE_URL=${url}`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY=${anon}`,
  `SUPABASE_SERVICE_ROLE_KEY=${service}`,
  'LAB_PASSWORD=TiendaLab-2026',
  'LAB_EMAIL_DOMAIN=tienda-stock.test',
  '',
].join('\n');

writeFileSync(envPath, contenido, { encoding: 'utf8' });
console.log('Entorno local escrito en app/.env.lab. Las claves no se muestran.');
