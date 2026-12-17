export function pesos(valor: number | null | undefined) {
  if (valor === null || valor === undefined || Number.isNaN(Number(valor))) return '—';
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: 0,
  }).format(Number(valor));
}

export function fechaCorta(valor: string | null | undefined) {
  if (!valor) return '—';
  const fecha = new Date(`${valor.slice(0, 10)}T12:00:00`);
  if (Number.isNaN(fecha.getTime())) return '—';
  return new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' }).format(fecha);
}

export function fechaNumerica(valor: string | null | undefined, zona = 'America/Argentina/Buenos_Aires') {
  if (!valor) return '—';
  const texto = valor.trim();
  const calendario = texto.length <= 10 ? texto.slice(0, 10) : diaEnZona(texto, zona);
  const partes = calendario.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!partes) return '—';
  return `${partes[3]}/${partes[2]}/${partes[1]}`;
}

function diaEnZona(valor: string, zona: string) {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zona,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(fecha);
}
