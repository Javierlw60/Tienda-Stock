export type OrdenLista =
  | 'nombre-asc'
  | 'nombre-desc'
  | 'codigo-asc'
  | 'codigo-desc'
  | 'ingreso-reciente'
  | 'ingreso-antiguo'
  | 'precio-asc'
  | 'precio-desc';

export const OPCIONES_ORDEN: { id: OrdenLista; etiqueta: string }[] = [
  { id: 'nombre-asc', etiqueta: 'Nombre A-Z' },
  { id: 'nombre-desc', etiqueta: 'Nombre Z-A' },
  { id: 'codigo-asc', etiqueta: 'Código ascendente' },
  { id: 'codigo-desc', etiqueta: 'Código descendente' },
  { id: 'ingreso-reciente', etiqueta: 'Ingresos recientes' },
  { id: 'ingreso-antiguo', etiqueta: 'Ingresos antiguos' },
  { id: 'precio-asc', etiqueta: 'Precio menor a mayor' },
  { id: 'precio-desc', etiqueta: 'Precio mayor a menor' },
];

const COLLATOR = new Intl.Collator('es-AR', { sensitivity: 'accent', numeric: true });

export type Ordenable = {
  nombre: string;
  codigo: number;
  fecha?: string;
  precio: number | string;
};

export function compararOrden(orden: OrdenLista) {
  return (a: Ordenable, b: Ordenable) => {
    let base = 0;
    if (orden === 'nombre-asc') base = COLLATOR.compare(a.nombre, b.nombre);
    else if (orden === 'nombre-desc') base = COLLATOR.compare(b.nombre, a.nombre);
    else if (orden === 'codigo-asc') base = a.codigo - b.codigo;
    else if (orden === 'codigo-desc') base = b.codigo - a.codigo;
    else if (orden === 'ingreso-reciente') base = (b.fecha ?? '').localeCompare(a.fecha ?? '');
    else if (orden === 'ingreso-antiguo') base = (a.fecha ?? '').localeCompare(b.fecha ?? '');
    else if (orden === 'precio-asc') base = Number(a.precio) - Number(b.precio);
    else base = Number(b.precio) - Number(a.precio);
    return base === 0 ? a.codigo - b.codigo : base;
  };
}
