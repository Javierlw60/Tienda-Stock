export type OrientacionHoja = 'vertical' | 'horizontal';
export type OrientacionElegida = OrientacionHoja | 'automatica';

export type MedidasHoja = {
  anchoHoja: number;
  altoHoja: number;
  ancho: number;
  alto: number;
  margenSuperior: number;
  margenInferior: number;
  margenIzquierdo: number;
  margenDerecho: number;
  separacionHorizontal: number;
  separacionVertical: number;
};

export type CapacidadHoja = {
  columnas: number;
  filas: number;
  porHoja: number;
  entra: boolean;
};

export type PlantillaEtiqueta = {
  id: string;
  nombre: string;
  orientacion: OrientacionHoja;
  ancho: number;
  alto: number;
  margenSuperior: number;
  margenInferior: number;
  margenIzquierdo: number;
  margenDerecho: number;
  separacionHorizontal: number;
  separacionVertical: number;
  filas: number;
  columnas: number;
};

export type HojaResuelta = CapacidadHoja & {
  orientacion: OrientacionHoja;
  anchoHoja: number;
  altoHoja: number;
  ancho: number;
  alto: number;
  margenSuperior: number;
  margenInferior: number;
  margenIzquierdo: number;
  margenDerecho: number;
  separacionHorizontal: number;
  separacionVertical: number;
  fija: boolean;
};

const A4_CORTO = 210;
const A4_LARGO = 297;

export function paginaA4(orientacion: OrientacionHoja) {
  return orientacion === 'horizontal'
    ? { ancho: A4_LARGO, alto: A4_CORTO }
    : { ancho: A4_CORTO, alto: A4_LARGO };
}

function cabe(cantidad: number, medida: number, separacion: number, util: number) {
  if (cantidad < 1 || medida <= 0) return false;
  const usado = cantidad * medida + Math.max(0, cantidad - 1) * separacion;
  return usado <= util + 0.001;
}

export function capacidadLibre(medidas: MedidasHoja): CapacidadHoja {
  const utilAncho = medidas.anchoHoja - medidas.margenIzquierdo - medidas.margenDerecho;
  const utilAlto = medidas.altoHoja - medidas.margenSuperior - medidas.margenInferior;
  const columnas = Math.floor((utilAncho + medidas.separacionHorizontal) / (medidas.ancho + medidas.separacionHorizontal));
  const filas = Math.floor((utilAlto + medidas.separacionVertical) / (medidas.alto + medidas.separacionVertical));
  const entra = columnas >= 1 && filas >= 1
    && cabe(columnas, medidas.ancho, medidas.separacionHorizontal, utilAncho)
    && cabe(filas, medidas.alto, medidas.separacionVertical, utilAlto);
  return {
    columnas: entra ? columnas : 0,
    filas: entra ? filas : 0,
    porHoja: entra ? columnas * filas : 0,
    entra,
  };
}

export function capacidadPlantilla(plantilla: PlantillaEtiqueta): CapacidadHoja & { entra: boolean } {
  const pagina = paginaA4(plantilla.orientacion);
  const utilAncho = pagina.ancho - plantilla.margenIzquierdo - plantilla.margenDerecho;
  const utilAlto = pagina.alto - plantilla.margenSuperior - plantilla.margenInferior;
  const entra = cabe(plantilla.columnas, plantilla.ancho, plantilla.separacionHorizontal, utilAncho)
    && cabe(plantilla.filas, plantilla.alto, plantilla.separacionVertical, utilAlto);
  return {
    columnas: plantilla.columnas,
    filas: plantilla.filas,
    porHoja: plantilla.columnas * plantilla.filas,
    entra,
  };
}

export function medidasOcupadas(
  columnas: number,
  filas: number,
  ancho: number,
  alto: number,
  separacionHorizontal: number,
  separacionVertical: number,
) {
  return {
    ancho: columnas * ancho + Math.max(0, columnas - 1) * separacionHorizontal,
    alto: filas * alto + Math.max(0, filas - 1) * separacionVertical,
  };
}

export function margenesCentrados(
  orientacion: OrientacionHoja,
  columnas: number,
  filas: number,
  ancho: number,
  alto: number,
  separacionHorizontal: number,
  separacionVertical: number,
) {
  const pagina = paginaA4(orientacion);
  const ocupado = medidasOcupadas(columnas, filas, ancho, alto, separacionHorizontal, separacionVertical);
  const margenHorizontal = (pagina.ancho - ocupado.ancho) / 2;
  const margenVertical = (pagina.alto - ocupado.alto) / 2;
  return {
    margenSuperior: margenVertical,
    margenInferior: margenVertical,
    margenIzquierdo: margenHorizontal,
    margenDerecho: margenHorizontal,
    entra: columnas >= 1 && filas >= 1 && margenHorizontal >= -0.001 && margenVertical >= -0.001,
  };
}

export function medidasLibres(
  orientacion: OrientacionHoja,
  ancho: number,
  alto: number,
  margen: number,
  separacion: number,
): MedidasHoja {
  const pagina = paginaA4(orientacion);
  return {
    anchoHoja: pagina.ancho,
    altoHoja: pagina.alto,
    ancho,
    alto,
    margenSuperior: margen,
    margenInferior: margen,
    margenIzquierdo: margen,
    margenDerecho: margen,
    separacionHorizontal: separacion,
    separacionVertical: separacion,
  };
}

export function elegirOrientacion(
  pedida: OrientacionElegida,
  ancho: number,
  alto: number,
  margen: number,
  separacion: number,
): OrientacionHoja {
  if (pedida === 'vertical' || pedida === 'horizontal') return pedida;
  const vertical = capacidadLibre(medidasLibres('vertical', ancho, alto, margen, separacion));
  const horizontal = capacidadLibre(medidasLibres('horizontal', ancho, alto, margen, separacion));
  return horizontal.porHoja > vertical.porHoja ? 'horizontal' : 'vertical';
}

export function resolverHojaLibre(
  pedida: OrientacionElegida,
  ancho: number,
  alto: number,
  margen: number,
  separacion: number,
): HojaResuelta {
  const orientacion = elegirOrientacion(pedida, ancho, alto, margen, separacion);
  const medidas = medidasLibres(orientacion, ancho, alto, margen, separacion);
  const capacidad = capacidadLibre(medidas);
  if (!capacidad.entra) return { ...medidas, ...capacidad, orientacion, fija: false };
  const centrado = margenesCentrados(
    orientacion,
    capacidad.columnas,
    capacidad.filas,
    ancho,
    alto,
    separacion,
    separacion,
  );
  return {
    ...medidas,
    ...capacidad,
    margenSuperior: centrado.margenSuperior,
    margenInferior: centrado.margenInferior,
    margenIzquierdo: centrado.margenIzquierdo,
    margenDerecho: centrado.margenDerecho,
    orientacion,
    fija: false,
  };
}

export function resolverPlantilla(plantilla: PlantillaEtiqueta): HojaResuelta {
  const pagina = paginaA4(plantilla.orientacion);
  const capacidad = capacidadPlantilla(plantilla);
  return {
    orientacion: plantilla.orientacion,
    anchoHoja: pagina.ancho,
    altoHoja: pagina.alto,
    ancho: plantilla.ancho,
    alto: plantilla.alto,
    margenSuperior: plantilla.margenSuperior,
    margenInferior: plantilla.margenInferior,
    margenIzquierdo: plantilla.margenIzquierdo,
    margenDerecho: plantilla.margenDerecho,
    separacionHorizontal: plantilla.separacionHorizontal,
    separacionVertical: plantilla.separacionVertical,
    columnas: plantilla.columnas,
    filas: plantilla.filas,
    porHoja: capacidad.porHoja,
    entra: capacidad.entra,
    fija: true,
  };
}

export function posicionEtiqueta(hoja: HojaResuelta, indice: number) {
  const columna = indice % hoja.columnas;
  const fila = Math.floor(indice / hoja.columnas);
  return {
    x: hoja.margenIzquierdo + columna * (hoja.ancho + hoja.separacionHorizontal),
    y: hoja.margenSuperior + fila * (hoja.alto + hoja.separacionVertical),
  };
}

export function hojasNecesarias(cantidad: number, porHoja: number) {
  if (cantidad <= 0 || porHoja <= 0) return 0;
  return Math.ceil(cantidad / porHoja);
}
