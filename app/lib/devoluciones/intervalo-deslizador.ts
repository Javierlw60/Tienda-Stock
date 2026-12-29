// Intervalo del deslizador. Queda centralizado para una futura moneda del comercio.
// No se toma del país del WhatsApp.

export const MONEDA_COMERCIO = 'ARS';

export function intervaloDeslizadorCentavos(moneda = MONEDA_COMERCIO) {
  if (moneda === 'ARS') return 10000;
  return 1;
}
