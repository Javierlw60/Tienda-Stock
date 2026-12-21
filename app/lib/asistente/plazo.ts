export const LIMITE_RESPUESTA_MS = 1500;

export function plazoVencido(inicio: number, limite = LIMITE_RESPUESTA_MS, ahora = performance.now()) {
  return ahora - inicio >= limite;
}

export function esperarDentroDelPlazo<T>(trabajo: PromiseLike<T>, limiteMs: number): Promise<T | 'agotado'> {
  if (limiteMs <= 0) return Promise.resolve('agotado');
  return new Promise((resolver) => {
    let cerrado = false;
    const cerrar = (valor: T | 'agotado') => {
      if (cerrado) return;
      cerrado = true;
      clearTimeout(plazo);
      resolver(valor);
    };
    const plazo = setTimeout(() => cerrar('agotado'), limiteMs);
    trabajo.then(
      (valor) => cerrar(valor),
      () => cerrar('agotado'),
    );
  });
}
