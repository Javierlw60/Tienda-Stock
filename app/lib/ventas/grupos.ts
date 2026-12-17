export type UnidadVendible = {
  id: string;
  codigo: number;
  nombre: string;
  modeloId: string | null;
  talle: string;
  color: string;
  precio: string;
  fecha: string;
  foto: string | null;
};

export function claveDeVariante(unidad: UnidadVendible) {
  const modelo = unidad.modeloId ?? `suelta:${unidad.id}`;
  return `${modelo}|${unidad.talle}|${unidad.color}|${unidad.precio}`;
}

export function agruparVariantes<T extends UnidadVendible>(unidades: T[]) {
  const mapa = new Map<string, T[]>();
  for (const unidad of unidades) {
    const clave = claveDeVariante(unidad);
    const grupo = mapa.get(clave);
    if (grupo) grupo.push(unidad);
    else mapa.set(clave, [unidad]);
  }
  return [...mapa.values()].map((grupo) => {
    const ordenadas = [...grupo].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.codigo - b.codigo);
    return { unidades: ordenadas, muestra: ordenadas[0] };
  });
}

export function siguienteDisponible<T extends { id: string }>(grupo: T[], ocupadas: Set<string>) {
  return grupo.find((unidad) => !ocupadas.has(unidad.id)) ?? null;
}

export function referenciaCodigos(codigos: number[]) {
  const lista = [...codigos].sort((a, b) => a - b);
  if (lista.length === 0) return '';
  if (lista.length === 1) return `#${lista[0]}`;
  const contiguos = lista.every((codigo, indice) => indice === 0 || codigo === lista[indice - 1] + 1);
  if (lista.length > 2 && contiguos) return `#${lista[0]} a #${lista[lista.length - 1]}`;
  if (lista.length <= 3) return lista.map((codigo) => `#${codigo}`).join(', ');
  return `#${lista[0]}…#${lista[lista.length - 1]} · ${lista.length} códigos`;
}
