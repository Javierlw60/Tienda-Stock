export type EstadoVidriera = 'disponible' | 'ultima' | 'agotado';

export function slugValido(slug: string) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && slug.length >= 3 && slug.length <= 40;
}

export function sugerirSlug(nombre: string) {
  const base = nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slugValido(base) ? base : '';
}

export function whatsappValido(numero: string) {
  return numero === '' || /^[0-9]{8,15}$/.test(numero);
}

export function textoConsulta(nombre: string, talle?: string | null, color?: string | null) {
  const detalles = [talle ? `talle ${talle}` : '', color ? `color ${color}` : ''].filter(Boolean);
  if (detalles.length === 0) return `Hola, consulto por ${nombre}.`;
  return `Hola, consulto por ${nombre}, ${detalles.join(', ')}.`;
}

export function enlaceWhatsapp(numero: string, texto: string) {
  if (!whatsappValido(numero) || numero === '') return null;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

export function etiquetaDisponibilidad(estado: EstadoVidriera) {
  if (estado === 'ultima') return 'Última unidad';
  if (estado === 'agotado') return 'Agotado';
  return 'Disponible';
}

export function etiquetaReposicion(fecha: string | null | undefined) {
  if (!fecha) return null;
  const [anio, mes, dia] = fecha.slice(0, 10).split('-');
  if (!anio || !mes || !dia) return null;
  return `Reposición prevista: ${dia}/${mes}/${anio}`;
}

export function etiquetaPrecio(valor: number | null | undefined) {
  if (valor === null || valor === undefined || Number.isNaN(Number(valor))) return null;
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(Number(valor));
}
