import { codificarCode128 } from '@/lib/etiquetas/code128';

export function CodigoBarras({ codigo }: { codigo: string }) {
  const { bits } = codificarCode128(codigo);
  const tramos: { x: number; ancho: number }[] = [];
  let cursor = 0;
  while (cursor < bits.length) {
    if (bits[cursor] !== '1') {
      cursor += 1;
      continue;
    }
    const inicio = cursor;
    while (cursor < bits.length && bits[cursor] === '1') cursor += 1;
    tramos.push({ x: inicio, ancho: cursor - inicio });
  }

  return (
    <svg
      viewBox={`0 0 ${bits.length} 40`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`Código de barras ${codigo}`}
      style={{ display: 'block', width: '100%', height: '100%', shapeRendering: 'crispEdges' }}
    >
      <rect width={bits.length} height="40" fill="#ffffff" />
      {tramos.map((tramo) => (
        <rect key={tramo.x} x={tramo.x} y="0" width={tramo.ancho} height="40" fill="#000000" />
      ))}
    </svg>
  );
}
