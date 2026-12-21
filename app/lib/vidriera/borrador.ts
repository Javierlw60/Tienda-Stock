export const CLAVE_VUELTA = 'ts-vidriera-desde-admin';
export const CLAVE_BORRADOR = 'ts-vidriera-borrador';

export type BorradorVidriera = {
  activa: boolean;
  nombre: string;
  slug: string;
  descripcion: string;
  contacto: string;
  whatsapp: string;
  pais: string;
  paisElegido: boolean;
  horarios: string;
  mostrarPrecio: boolean;
  mostrarCantidad: boolean;
  ocultarSinFoto: boolean;
  sinStock: 'mostrar' | 'ocultar';
};

export function guardarVistaPrevia(formulario: HTMLFormElement) {
  const datos = new FormData(formulario);
  const sinStock = String(datos.get('sin_stock') ?? 'mostrar');
  const borrador: BorradorVidriera = {
    activa: datos.get('activa') === 'si',
    nombre: String(datos.get('nombre') ?? ''),
    slug: String(datos.get('slug') ?? ''),
    descripcion: String(datos.get('descripcion') ?? ''),
    contacto: String(datos.get('contacto') ?? ''),
    whatsapp: String(datos.get('whatsapp') ?? ''),
    pais: String(datos.get('pais') ?? ''),
    paisElegido: datos.get('pais_elegido') === 'si',
    horarios: String(datos.get('horarios') ?? ''),
    mostrarPrecio: datos.get('mostrar_precio') === 'si',
    mostrarCantidad: datos.get('mostrar_cantidad') === 'si',
    ocultarSinFoto: datos.get('ocultar_sin_foto') === 'si',
    sinStock: sinStock === 'ocultar' ? 'ocultar' : 'mostrar',
  };
  sessionStorage.setItem(CLAVE_BORRADOR, JSON.stringify(borrador));
  sessionStorage.setItem(CLAVE_VUELTA, '1');
}

export function leerBorrador(): BorradorVidriera | null {
  try {
    const crudo = sessionStorage.getItem(CLAVE_BORRADOR);
    if (!crudo) return null;
    const datos = JSON.parse(crudo) as BorradorVidriera;
    if (!datos || typeof datos.nombre !== 'string' || typeof datos.slug !== 'string') return null;
    return {
      ...datos,
      pais: typeof datos.pais === 'string' ? datos.pais : '',
      paisElegido: datos.paisElegido === true,
    };
  } catch {
    return null;
  }
}

export function limpiarBorrador() {
  sessionStorage.removeItem(CLAVE_BORRADOR);
}

export function esVistaAdministrativa() {
  return sessionStorage.getItem(CLAVE_VUELTA) === '1';
}
