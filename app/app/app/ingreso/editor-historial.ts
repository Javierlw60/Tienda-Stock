type FondoPaso = 'original' | 'white' | 'transparent';

export type MascaraCompacta =
  | { tipo: 'plana'; datos: Uint8Array }
  | { tipo: 'corridas'; datos: Uint8Array; largo: number };

export type PasoEdicion = {
  mascara: MascaraCompacta;
  giro: number;
  centrado: boolean;
  margen: number;
  fondo: FondoPaso;
  automatica: boolean;
};

export type PilaEdicion = {
  pasado: PasoEdicion[];
  futuro: PasoEdicion[];
};

export const CUPO_HISTORIAL = 30;

export function pilaVacia(): PilaEdicion {
  return { pasado: [], futuro: [] };
}

export function guardarMascara(alpha: Uint8Array): MascaraCompacta {
  let bytes = 0;
  for (let i = 0; i < alpha.length; ) {
    const valor = alpha[i];
    const fin = Math.min(alpha.length, i + 65535);
    let n = 1;
    while (i + n < fin && alpha[i + n] === valor) n += 1;
    bytes += 3;
    if (bytes >= alpha.length) return { tipo: 'plana', datos: alpha };
    i += n;
  }
  const datos = new Uint8Array(bytes);
  let escrito = 0;
  for (let i = 0; i < alpha.length; ) {
    const valor = alpha[i];
    const fin = Math.min(alpha.length, i + 65535);
    let n = 1;
    while (i + n < fin && alpha[i + n] === valor) n += 1;
    datos[escrito] = valor;
    datos[escrito + 1] = n >> 8;
    datos[escrito + 2] = n & 255;
    escrito += 3;
    i += n;
  }
  return { tipo: 'corridas', datos, largo: alpha.length };
}

export function leerMascara(mascara: MascaraCompacta): Uint8Array {
  if (mascara.tipo === 'plana') return mascara.datos;
  const alpha = new Uint8Array(mascara.largo);
  let destino = 0;
  for (let i = 0; i < mascara.datos.length; i += 3) {
    const n = (mascara.datos[i + 1] << 8) | mascara.datos[i + 2];
    alpha.fill(mascara.datos[i], destino, destino + n);
    destino += n;
  }
  return alpha;
}

export function anotar(pila: PilaEdicion, anterior: PasoEdicion) {
  pila.pasado.push(anterior);
  if (pila.pasado.length > CUPO_HISTORIAL) pila.pasado.shift();
  pila.futuro = [];
}

export function retroceder(pila: PilaEdicion, actual: PasoEdicion) {
  const anterior = pila.pasado.pop();
  if (!anterior) return null;
  pila.futuro.push(actual);
  return anterior;
}

export function avanzar(pila: PilaEdicion, actual: PasoEdicion) {
  const siguiente = pila.futuro.pop();
  if (!siguiente) return null;
  pila.pasado.push(actual);
  if (pila.pasado.length > CUPO_HISTORIAL) pila.pasado.shift();
  return siguiente;
}
