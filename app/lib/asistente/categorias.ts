export function categoriaDelComercio(sugerida: string, categorias: string[]) {
  const clave = sugerida.trim().toLocaleLowerCase('es');
  if (!clave) return null;
  const grupos = new Map<string, number>();
  for (const categoria of categorias) {
    const nombre = categoria.trim();
    if (nombre.toLocaleLowerCase('es') !== clave) continue;
    grupos.set(nombre, (grupos.get(nombre) ?? 0) + 1);
  }
  if (grupos.size === 0) return null;
  return [...grupos.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es'))[0][0];
}
