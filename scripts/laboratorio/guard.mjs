// Impide que un script del laboratorio hable con Supabase remoto
// o con el laboratorio de otro proyecto.

const ORIGEN_PROPIO = 'http://127.0.0.1:55441';
const PUERTOS_AJENOS = new Set([
  '54321',
  '54322',
  '54323',
  '54324',
  '54327',
  '55424',
  '55425',
  '55431',
  '55432',
]);

export function assertLabUrl(url, etiqueta = 'URL') {
  if (typeof url !== 'string' || url.trim() === '') {
    console.error(`${etiqueta}: falta la URL del laboratorio. La operación se detiene.`);
    process.exit(1);
  }

  let parsed;
  try {
    parsed = new URL(url.trim());
  } catch {
    console.error(`${etiqueta}: la URL no es válida. La operación se detiene.`);
    process.exit(1);
  }

  const host = parsed.hostname.toLowerCase();
  const remoto =
    host.endsWith('supabase.co') ||
    host.endsWith('supabase.in') ||
    host.includes('supabase.com');
  const propio =
    parsed.protocol === 'http:' &&
    host === '127.0.0.1' &&
    parsed.port === '55441' &&
    (parsed.pathname === '/' || parsed.pathname === '');

  if (remoto || PUERTOS_AJENOS.has(parsed.port) || !propio || parsed.origin !== ORIGEN_PROPIO) {
    console.error(
      `${etiqueta}: no corresponde al laboratorio tienda-stock-lab-local en 127.0.0.1:55441. La operación se detiene.`
    );
    process.exit(1);
  }
}
