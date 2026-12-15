const LADO = 1024;
let cadena: Promise<void> = Promise.resolve();
let enEspera = 0;

export function cupoDeForma() {
  return enEspera < 6;
}

export function enTurno<T>(tarea: () => Promise<T>) {
  if (enEspera >= 6) return Promise.reject(new Error('Hay otra fotografía en proceso'));
  enEspera += 1;
  const resultado = cadena.then(tarea, tarea);
  cadena = resultado.then(
    () => undefined,
    () => undefined,
  );
  return resultado.finally(() => {
    enEspera -= 1;
  });
}

export async function segmentarEnTrabajador(jpeg: Buffer) {
  const puerto = process.env.FORMA_PUERTO;
  const secreto = process.env.FORMA_SECRETO;
  if (!puerto || !secreto) throw new Error('El procesador de Forma no está configurado');
  let respuesta: Response;
  try {
    respuesta = await fetch(`http://127.0.0.1:${puerto}/segmentar`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg', 'X-Forma-Secreto': secreto },
      body: new Uint8Array(jpeg),
      signal: AbortSignal.timeout(120_000),
      cache: 'no-store',
    });
  } catch {
    throw new Error('El procesador de Forma no respondió');
  }
  if (respuesta.status === 429) throw new Error('Hay otra fotografía en proceso');
  if (!respuesta.ok) throw new Error('No se pudo quitar el fondo');
  const bytes = Buffer.from(await respuesta.arrayBuffer());
  if (bytes.length !== LADO * LADO) throw new Error('La máscara está incompleta');
  return bytes;
}
