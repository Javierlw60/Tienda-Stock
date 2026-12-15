const COMERCIO_PRUEBA = 'a69e055d-8d6d-4a2d-8b0e-bbff6ea98305';

export function formaHabilitada(tenantId: string | null | undefined) {
  if (process.env.FORMA_EXPERIMENTAL !== '1' || !tenantId) return false;
  const lista = (process.env.FORMA_COMERCIOS || COMERCIO_PRUEBA)
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return lista.includes(tenantId.toLowerCase());
}
