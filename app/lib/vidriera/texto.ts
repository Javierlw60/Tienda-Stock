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

export const EJEMPLO_WHATSAPP = '54911 1234 5678';

export function whatsappValido(numero: string) {
  return numero === '' || /^[0-9]{8,15}$/.test(numero);
}

export function normalizarWhatsapp(entrada: string): { numero: string } | { error: string } {
  const limpio = entrada.trim();
  if (!limpio) return { numero: '' };

  let digitos = limpio.replace(/[\s().-]/g, '');
  if (digitos.startsWith('+')) digitos = digitos.slice(1);
  if (digitos.startsWith('00')) digitos = digitos.slice(2);
  if (!/^\d+$/.test(digitos)) {
    return { error: `El WhatsApp solo puede tener números. Ejemplo: ${EJEMPLO_WHATSAPP}.` };
  }

  const nacional = digitos.match(/^0(\d{2,4})15(\d{6,8})$/);
  if (nacional) {
    const numero = `549${nacional[1]}${nacional[2]}`;
    if (numero.length >= 12 && numero.length <= 15) return { numero };
  }

  const conPais = digitos.match(/^54(?:9)?(\d{2,4})15(\d{6,8})$/);
  if (conPais) {
    const numero = `549${conPais[1]}${conPais[2]}`;
    if (numero.length >= 12 && numero.length <= 15) return { numero };
  }

  const habitual = digitos.match(/^(\d{2,4})15(\d{6,8})$/);
  if (habitual && !digitos.startsWith('54')) {
    const numero = `549${habitual[1]}${habitual[2]}`;
    if (numero.length === 13) return { numero };
  }

  if (digitos.startsWith('54') && digitos.length >= 12 && digitos.length <= 15) return { numero: digitos };
  if (digitos.length >= 8 && digitos.length <= 15 && !digitos.startsWith('0')) return { numero: digitos };

  return {
    error: `El número no se puede interpretar. Ejemplo: ${EJEMPLO_WHATSAPP}. También vale 011 15 1234 5678.`,
  };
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
