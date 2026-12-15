const PIXELES = 85_000_000;
const TRABAJO = 7_000_000;

export function medidaDeTrabajo(ancho: number, alto: number) {
  if (!ancho || !alto || ancho < 1 || alto < 1 || ancho * alto > PIXELES) {
    throw new Error('La imagen supera el tamaño admitido');
  }
  const factor = Math.min(1, 3200 / Math.max(ancho, alto), Math.sqrt(TRABAJO / (ancho * alto)));
  return {
    ancho: Math.max(1, Math.round(ancho * factor)),
    alto: Math.max(1, Math.round(alto * factor)),
  };
}
