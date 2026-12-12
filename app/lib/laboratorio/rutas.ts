const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function rutaFotoLaboratorio(tenantId: string, fotoId: string): string {
  if (!UUID.test(tenantId) || !UUID.test(fotoId)) {
    throw new Error('Identificador inválido');
  }
  return `${tenantId}/${fotoId}.webp`;
}

export function rutaPerteneceAlComercio(ruta: string, tenantId: string): boolean {
  if (!UUID.test(tenantId) || ruta.includes('..') || ruta.includes('\\')) return false;
  const [carpeta, archivo] = ruta.split('/');
  if (!archivo || ruta.split('/').length !== 2) return false;
  return carpeta === tenantId && archivo.endsWith('.webp');
}
