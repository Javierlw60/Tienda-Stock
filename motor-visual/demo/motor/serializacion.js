/**
 * Serialización versionada de descriptores visuales.
 *
 * Los descriptores se guardan precalculados para que una búsqueda NO tenga que
 * descargar ni procesar todas las fotografías del inventario: se carga el
 * catálogo de descriptores y se compara en memoria.
 *
 * FORMATO:
 *  - Cada descriptor lleva `formato` (número entero) y `extractor` (versión).
 *  - Si el formato del archivo no coincide con FORMATO_DESCRIPTOR actual, la
 *    deserialización falla con VERSION_DESCRIPTOR y el descriptor debe
 *    REGENERARSE desde la fotografía original (mecanismo explícito: no se
 *    intenta "adivinar" datos que no están en el archivo).
 *
 * Un descriptor 1.x (sin layout espacial) no puede convertirse a 2.x sin la
 * imagen, porque el layout no se puede reconstruir desde las características
 * globales. Por eso la regeneración es explícita y no silenciosa.
 */

             
                          
                   
                 
                   
            
                    
import { FORMATO_DESCRIPTOR } from './types.js';

/** Descriptor serializado a JSON (sin BigInt ni Float32Array). */
                                        
                                              
                  
                                              
                    
                                                       
               
                  
                  
                  
                 
             
                                                   
                                                      
    
                   
                              
                                      
                       
 

/** Item de catálogo serializado: descriptor + ids que YA declaró el comercio. */
                                          
                       
                          
                            
                                          
                                         
 

/** Catálogo completo serializado (un comercio). */
                                      
                  
                                   
 

/** Entrada para armar un catálogo serializado desde descriptores en memoria. */
                                      
                       
                           
                             
                                          
                                           
 

/** Item de catálogo ya deserializado y validado. */
                                            
                       
                          
                            
                                          
                                           
 

// ─── Helpers ───────────────────────────────────────────────────────

function hashAHex(h                )         {
  return h.toString(16).padStart(16, '0');
}

function hexAHash(hex        )                        {
  if (typeof hex !== 'string' || !/^[0-9a-fA-F]{1,16}$/.test(hex)) return null;
  return BigInt('0x' + hex);
}

function aNumero(x                         )           {
  return Array.from(x                );
}

function aFloat32(x         , largo               )                      {
  if (!Array.isArray(x) || x.some((v) => typeof v !== 'number' || !Number.isFinite(v))) {
    return null;
  }
  if (largo !== null && x.length !== largo) return null;
  return Float32Array.from(x            );
}

// ─── Serialización ─────────────────────────────────────────────────

export function serializarCaracteristicas(
  car                         
)                        {
  return {
    formato: FORMATO_DESCRIPTOR,
    extractor: car.version,
    hash: hashAHex(car.hash),
    histH: aNumero(car.histogramaColor.binsH),
    histS: aNumero(car.histogramaColor.binsS),
    histV: aNumero(car.histogramaColor.binsV),
    grad: aNumero(car.histogramaGradientes.bins),
    momentos: { ...car.momentosColor },
    layout: aNumero(car.layout.celdas),
    coloresDominantes: [...car.coloresDominantes],
    descriptor: aNumero(car.descriptor),
  };
}

/**
 * ¿Este dato serializado necesita regenerarse desde la foto para usarse?
 * Devuelve true para formatos anteriores, desconocidos o corruptos.
 */
export function requiereRegeneracion(dato         )          {
  if (typeof dato !== 'object' || dato === null) return true;
  const formato = (dato                         ).formato;
  return formato !== FORMATO_DESCRIPTOR;
}

/**
 * Deserializa un descriptor guardado.
 * Solo acepta el formato actual; cualquier otro formato exige regeneración
 * explícita desde la fotografía original.
 */
export function deserializarCaracteristicas(
  dato         
)                                     {
  if (typeof dato !== 'object' || dato === null) {
    return {
      ok: false,
      error: { codigo: 'DESCRIPTOR_INVALIDO', detalle: 'El descriptor no es un objeto' },
    };
  }
  const d = dato                                  ;

  if (d.formato !== FORMATO_DESCRIPTOR) {
    return {
      ok: false,
      error: {
        codigo: 'VERSION_DESCRIPTOR',
        detalle:
          `Formato de descriptor ${String(d.formato)} no soportado ` +
          `(actual: ${FORMATO_DESCRIPTOR}). Regenerá el descriptor desde la ` +
          `fotografía original con procesarFoto()/extraerCaracteristicas().`,
      },
    };
  }

  const hash = hexAHash(d.hash ?? '');
  const histH = aFloat32(d.histH, 12);
  const histS = aFloat32(d.histS, 6);
  const histV = aFloat32(d.histV, 6);
  const grad = aFloat32(d.grad, 8);
  const layoutCeldas = aFloat32(d.layout, 27); // DIMS_LAYOUT (3×3×3)
  const descriptor = aFloat32(d.descriptor, null);
  const mom = d.momentos;

  const momentosOk =
    typeof mom === 'object' && mom !== null &&
    ['mediaR', 'mediaG', 'mediaB', 'desvioR', 'desvioG', 'desvioB'].every(
      (k) => typeof (mom                           )[k] === 'number'
    );

  if (
    hash === null || !histH || !histS || !histV || !grad ||
    !layoutCeldas || !descriptor || !momentosOk
  ) {
    return {
      ok: false,
      error: {
        codigo: 'DESCRIPTOR_INVALIDO',
        detalle: 'El descriptor está incompleto o corrupto. Regeneralo desde la foto.',
      },
    };
  }

  return {
    ok: true,
    valor: {
      version: typeof d.extractor === 'string' ? d.extractor : 'desconocida',
      formatoVersion: FORMATO_DESCRIPTOR,
      hash,
      histogramaColor: { binsH: histH, binsS: histS, binsV: histV },
      momentosColor: { ...(mom                                            ) },
      histogramaGradientes: { bins: grad },
      layout: { celdas: layoutCeldas }                    ,
      coloresDominantes: Array.isArray(d.coloresDominantes)
        ? d.coloresDominantes.filter((c) => typeof c === 'string')
        : [],
      descriptor,
    },
  };
}

// ─── Catálogo (para precálculo y reutilización) ────────────────────

export function serializarCatalogo(items                       )                      {
  return {
    formato: FORMATO_DESCRIPTOR,
    items: items.map((it) => ({
      referenciaId: it.referenciaId,
      modeloId: it.modeloId ?? null,
      varianteId: it.varianteId ?? null,
      metadata: it.metadata,
      caracteristicas: serializarCaracteristicas(it.caracteristicas),
    })),
  };
}

export function deserializarCatalogo(
  dato         
)                                         {
  if (typeof dato !== 'object' || dato === null) {
    return {
      ok: false,
      error: { codigo: 'DESCRIPTOR_INVALIDO', detalle: 'El catálogo no es un objeto' },
    };
  }
  const cat = dato                                ;
  if (cat.formato !== FORMATO_DESCRIPTOR) {
    return {
      ok: false,
      error: {
        codigo: 'VERSION_DESCRIPTOR',
        detalle:
          `Catálogo con formato ${String(cat.formato)} (actual: ` +
          `${FORMATO_DESCRIPTOR}). Regenerá los descriptores desde las fotos.`,
      },
    };
  }
  if (!Array.isArray(cat.items)) {
    return {
      ok: false,
      error: { codigo: 'DESCRIPTOR_INVALIDO', detalle: 'El catálogo no tiene items' },
    };
  }

  const salida                              = [];
  for (const it of cat.items) {
    const car = deserializarCaracteristicas(it?.caracteristicas);
    if (!car.ok) return car;
    salida.push({
      referenciaId: String(it.referenciaId),
      modeloId: it.modeloId ?? null,
      varianteId: it.varianteId ?? null,
      metadata: it.metadata,
      caracteristicas: car.valor,
    });
  }
  return { ok: true, valor: salida };
}
