export const MAXIMO_CUERPO = 8_388_608;

export async function leerCuerpoAcotado(
  request: Request,
  maximo = MAXIMO_CUERPO,
  signal?: AbortSignal,
): Promise<Buffer | 'excede' | 'agotado'> {
  const declarado = request.headers.get('content-length');
  if (declarado !== null) {
    const numero = Number(declarado);
    if (!Number.isFinite(numero) || numero < 0 || numero > maximo) return 'excede';
  }
  if (signal?.aborted) return 'agotado';
  const flujo = request.body;
  if (!flujo) return Buffer.alloc(0);
  const lector = flujo.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      if (signal?.aborted) {
        await lector.cancel().catch(() => undefined);
        return 'agotado';
      }
      const { done, value } = await lector.read();
      if (done) break;
      if (!value?.byteLength) continue;
      total += value.byteLength;
      if (total > maximo) {
        await lector.cancel().catch(() => undefined);
        return 'excede';
      }
      partes.push(value);
    }
  } catch {
    await lector.cancel().catch(() => undefined);
    return signal?.aborted ? 'agotado' : 'excede';
  }
  return Buffer.concat(partes);
}
