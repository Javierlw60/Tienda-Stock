/**
 * Preprocesamiento de imágenes — normalización, orientación, redimensionado.
 * Sin dependencias externas. Funciona en navegador y Node.js.
 */

             
                
                    
            
                    

const LADO_DEFECTO = 512;

/**
 * Normaliza una entrada de imagen a un ImagenNormalizada de tamaño controlado.
 * - Corrige orientación EXIF si se provee.
 * - Redimensiona proporcionalmente (sin deformar).
 * - Controla memoria: nunca crea buffers mayores al necesario.
 */
export async function normalizarImagen(
  entrada               ,
  tamanoMaximo         = LADO_DEFECTO
)                                        {
  try {
    // Caso 1: ya es ImageData
    if (esImageData(entrada)) {
      return redimensionarImageData(entrada, tamanoMaximo);
    }

    // Caso 2: Blob/File (navegador)
    if (typeof createImageBitmap !== 'undefined' && entrada.blob) {
      const opciones                     = {
        // El lado mayor queda acotado en el paso siguiente. Pedir un ancho
        // máximo evita decodificar una foto de celular a tamaño completo.
        resizeWidth: tamanoMaximo,
      };
      if (entrada.orientacionExif !== undefined) {
        opciones.imageOrientation =
          entrada.orientacionExif === 1 ? 'none' : 'from-image';
      }
      const bitmap = await createImageBitmap(entrada.blob, opciones);
      const resultado = redimensionarBitmap(bitmap, tamanoMaximo);
      bitmap.close();
      return resultado;
    }

    return {
      ok: false,
      error: {
        codigo: 'IMAGEN_INVALIDA',
        detalle: 'Formato de entrada no soportado en este entorno',
      },
    };
  } catch (e) {
    return {
      ok: false,
      error: {
        codigo: 'PROCESAMIENTO_FALLIDO',
        detalle: e instanceof Error ? e.message : 'Error desconocido',
      },
    };
  }
}

function esImageData(x         )                 {
  return (
    typeof x === 'object' &&
    x !== null &&
    'data' in x &&
    'width' in x &&
    'height' in x &&
    (x             ).data instanceof Uint8ClampedArray
  );
}

/** Redimensiona ImageData proporcionalmente con interpolación por vecino más cercano (rápida y sin deps). */
function redimensionarImageData(
  img           ,
  tamanoMaximo        
)                               {
  const { width: w0, height: h0, data: d0 } = img;

  if (w0 <= 0 || h0 <= 0) {
    return {
      ok: false,
      error: { codigo: 'DIMENSION_INVALIDA', detalle: `${w0}x${h0}` },
    };
  }
  if (d0.length === 0) {
    return {
      ok: false,
      error: { codigo: 'IMAGEN_VACIA', detalle: '0 píxeles' },
    };
  }

  const escala = Math.min(1, tamanoMaximo / Math.max(w0, h0));
  const w1 = Math.max(1, Math.round(w0 * escala));
  const h1 = Math.max(1, Math.round(h0 * escala));

  if (w1 === w0 && h1 === h0) {
    return {
      ok: true,
      valor: { pixels: new Uint8ClampedArray(d0), width: w0, height: h0 },
    };
  }

  const salida = new Uint8ClampedArray(w1 * h1 * 4);
  const relX = w0 / w1;
  const relY = h0 / h1;

  for (let y = 0; y < h1; y++) {
    const sy = Math.min(h0 - 1, Math.floor(y * relY));
    for (let x = 0; x < w1; x++) {
      const sx = Math.min(w0 - 1, Math.floor(x * relX));
      const origen = (sy * w0 + sx) * 4;
      const destino = (y * w1 + x) * 4;
      salida[destino] = d0[origen];
      salida[destino + 1] = d0[origen + 1];
      salida[destino + 2] = d0[origen + 2];
      salida[destino + 3] = d0[origen + 3];
    }
  }

  return { ok: true, valor: { pixels: salida, width: w1, height: h1 } };
}

/** Redimensiona un ImageBitmap dibujándolo en un canvas. */
function redimensionarBitmap(
  bitmap             ,
  tamanoMaximo        
)                               {
  const escala = Math.min(1, tamanoMaximo / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * escala));
  const h = Math.max(1, Math.round(bitmap.height * escala));

  const canvas =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : Object.assign(document.createElement('canvas'), { width: w, height: h });

  const ctx = canvas.getContext('2d')   
                                       
                              
          ;
  if (!ctx) {
    return {
      ok: false,
      error: {
        codigo: 'PROCESAMIENTO_FALLIDO',
        detalle: 'No se pudo obtener contexto 2D',
      },
    };
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  return { ok: true, valor: { pixels: imgData.data, width: w, height: h } };
}

/**
 * Convierte RGBA a escala de grises (luminancia ponderada).
 * Devuelve Float32Array para cálculos posteriores.
 */
export function aEscalaDeGrises(img                   )               {
  const { pixels, width, height } = img;
  const salida = new Float32Array(width * height);
  for (let i = 0, j = 0; i < pixels.length; i += 4, j++) {
    salida[j] =
      0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
  }
  return salida;
}
