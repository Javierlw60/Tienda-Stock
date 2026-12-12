const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '::1']);

/** El laboratorio solo responde si el proceso apunta al Supabase local y la bandera está puesta. */
export function laboratorioLocalHabilitado(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.LABORATORIO_VISUAL !== 'local') return false;
  const cruda = env.NEXT_PUBLIC_SUPABASE_URL;
  if (!cruda) return false;
  try {
    const url = new URL(cruda);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    return HOSTS_LOCALES.has(url.hostname);
  } catch {
    return false;
  }
}
