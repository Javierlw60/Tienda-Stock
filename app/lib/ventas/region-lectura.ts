export type Rectangulo = { left: number; top: number; width: number; height: number };

export type Recorte = { x: number; y: number; ancho: number; alto: number };

export type ImagenContenida = Rectangulo & { escala: number };

/** Rectángulo real de un video con object-fit: contain, incluidas las franjas. */
export function imagenContenida(marco: Rectangulo, videoAncho: number, videoAlto: number): ImagenContenida | null {
  if (videoAncho <= 0 || videoAlto <= 0 || marco.width <= 0 || marco.height <= 0) return null;
  const escala = Math.min(marco.width / videoAncho, marco.height / videoAlto);
  const width = videoAncho * escala;
  const height = videoAlto * escala;
  return {
    escala,
    width,
    height,
    left: marco.left + (marco.width - width) / 2,
    top: marco.top + (marco.height - height) / 2,
  };
}

/** Guía horizontal centrada y completa dentro de la imagen, no de las franjas. */
export function guiaEnImagen(marco: Rectangulo, videoAncho: number, videoAlto: number): Rectangulo | null {
  const imagen = imagenContenida(marco, videoAncho, videoAlto);
  if (!imagen) return null;
  const width = Math.max(64, Math.min(imagen.width * 0.86, 512, imagen.width - 8));
  const height = Math.max(40, Math.min(imagen.height * 0.34, 112, imagen.height - 8));
  return {
    width,
    height,
    left: imagen.left + (imagen.width - width) / 2 - marco.left,
    top: imagen.top + (imagen.height - height) / 2 - marco.top,
  };
}

/** Recorte del fotograma que coincide con el interior de la guía. */
export function recorteDeGuia(marco: Rectangulo, guia: Rectangulo, videoAncho: number, videoAlto: number): Recorte | null {
  const imagen = imagenContenida(marco, videoAncho, videoAlto);
  if (!imagen || guia.width < 8 || guia.height < 8) return null;
  const margen = 1;
  const dentro = guia.left >= imagen.left - margen
    && guia.top >= imagen.top - margen
    && guia.left + guia.width <= imagen.left + imagen.width + margen
    && guia.top + guia.height <= imagen.top + imagen.height + margen;
  if (!dentro) return null;
  const x = (guia.left - imagen.left) / imagen.escala;
  const y = (guia.top - imagen.top) / imagen.escala;
  const ancho = guia.width / imagen.escala;
  const alto = guia.height / imagen.escala;
  const sx = Math.max(0, Math.floor(x));
  const sy = Math.max(0, Math.floor(y));
  const ex = Math.min(videoAncho, Math.ceil(x + ancho));
  const ey = Math.min(videoAlto, Math.ceil(y + alto));
  if (ex - sx < 8 || ey - sy < 8) return null;
  return { x: sx, y: sy, ancho: ex - sx, alto: ey - sy };
}

/** Un solo código, o ninguno si hay cero o más de uno. */
export function unicoCodigo(valores: string[]): string | null {
  const distintos = [...new Set(valores.map((valor) => valor.replace(/\D/g, '')).filter(Boolean))];
  return distintos.length === 1 ? distintos[0] : null;
}
