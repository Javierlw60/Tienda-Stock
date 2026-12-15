import { createHash, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';
import { derivarBuffer, firmaValida } from '@/lib/inventario/imagen';
import { componer, orientar, type FondoForma, type RecetaForma } from '@/lib/forma/componer';
import { cupoDeForma, enTurno, segmentarEnTrabajador } from '@/lib/forma/procesador';

const BALDE = 'forma-privado';
const MAXIMO = 12 * 1024 * 1024;

function hashDe(buffer: Buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

function mimeDe(buffer: Buffer) {
  if (buffer[0] === 0xff) return 'image/jpeg';
  if (buffer[0] === 0x89) return 'image/png';
  return 'image/webp';
}

export async function guardarOriginal(
  supabase: SupabaseClient,
  tenantId: string,
  autorId: string,
  clave: string,
  buffer: Buffer,
) {
  if (buffer.byteLength < 32 || buffer.byteLength > MAXIMO) throw new Error('La fotografía supera el tamaño admitido');
  if (!firmaValida(buffer)) throw new Error('La fotografía tiene que ser JPG, PNG o WebP');
  const meta = await sharp(buffer, { failOn: 'error', animated: false }).metadata();
  if (!meta.width || !meta.height || meta.width * meta.height > 20_000_000) {
    throw new Error('La imagen supera el tamaño admitido');
  }
  const hash = hashDe(buffer);
  const { data: previo } = await supabase
    .from('forma_activos')
    .select('id, hash, ancho, alto, ruta')
    .eq('clave', clave)
    .maybeSingle();

  if (previo?.hash === hash) {
    return { activoId: previo.id as string, hash, ancho: previo.ancho as number, alto: previo.alto as number };
  }
  if (previo) {
    const { data: ligada } = await supabase
      .from('forma_revisiones')
      .select('id')
      .eq('activo_id', previo.id)
      .not('foto_id', 'is', null)
      .limit(1);
    if (ligada?.length) throw new Error('Esta clave ya confirmó una fotografía');
  }

  const activoId = (previo?.id as string | undefined) ?? randomUUID();
  const ruta = `${tenantId}/${activoId}/${hash.slice(0, 16)}-original`;
  const carga = await supabase.storage.from(BALDE).upload(ruta, buffer, {
    contentType: mimeDe(buffer),
    upsert: false,
  });
  if (carga.error) throw new Error('No se pudo reservar la fotografía');

  if (previo) {
    const { error } = await supabase
      .from('forma_activos')
      .update({ hash, ancho: meta.width, alto: meta.height, bytes: buffer.byteLength, ruta })
      .eq('id', activoId);
    if (error) {
      await supabase.storage.from(BALDE).remove([ruta]);
      throw new Error('No se pudo reservar la fotografía');
    }
    if (previo.ruta) await supabase.storage.from(BALDE).remove([previo.ruta as string]);
  } else {
    const { error } = await supabase.from('forma_activos').insert({
      id: activoId,
      tenant_id: tenantId,
      autor_id: autorId,
      clave,
      hash,
      ancho: meta.width,
      alto: meta.height,
      bytes: buffer.byteLength,
      ruta,
    });
    if (error) {
      await supabase.storage.from(BALDE).remove([ruta]);
      const { data: ahora } = await supabase.from('forma_activos').select('id, hash, ancho, alto').eq('clave', clave).maybeSingle();
      if (ahora?.hash === hash) {
        return { activoId: ahora.id as string, hash, ancho: ahora.ancho as number, alto: ahora.alto as number };
      }
      throw new Error('No se pudo reservar la fotografía');
    }
  }
  return { activoId, hash, ancho: meta.width, alto: meta.height };
}

async function leerOriginal(supabase: SupabaseClient, ruta: string) {
  const { data, error } = await supabase.storage.from(BALDE).download(ruta);
  if (error || !data) throw new Error('No se encontró la fotografía original');
  return Buffer.from(await data.arrayBuffer());
}

export async function leerBase(supabase: SupabaseClient, tenantId: string, activoId: string) {
  const { data: activo } = await supabase.from('forma_activos').select('ruta, tenant_id').eq('id', activoId).maybeSingle();
  if (!activo || activo.tenant_id !== tenantId) throw new Error('La fotografía no pertenece a este comercio');
  const original = await leerOriginal(supabase, activo.ruta as string);
  return (await orientar(original)).trabajo;
}

export async function pedirSegmentacion(supabase: SupabaseClient, tenantId: string, activoId: string) {
  const { data: activo } = await supabase
    .from('forma_activos')
    .select('id, hash, ruta')
    .eq('id', activoId)
    .maybeSingle();
  if (!activo) throw new Error('La fotografía no pertenece a este comercio');

  const { data: listo } = await supabase
    .from('forma_trabajos')
    .select('id')
    .eq('activo_id', activoId)
    .eq('hash', activo.hash)
    .eq('estado', 'listo')
    .order('creado_en', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (listo) return { trabajoId: listo.id as string, repetido: true };
  if (!cupoDeForma()) throw new Error('Hay otra fotografía en proceso');

  const trabajoId = randomUUID();
  const { error } = await supabase.from('forma_trabajos').insert({
    id: trabajoId,
    tenant_id: tenantId,
    activo_id: activoId,
    hash: activo.hash,
    estado: 'pendiente',
  });
  if (error) throw new Error('No se pudo iniciar el recorte');

  void enTurno(() => ejecutarSegmentacion(supabase, tenantId, activoId, trabajoId, activo.hash as string, activo.ruta as string)).catch(
    async (error: unknown) => {
      const mensaje = error instanceof Error ? error.message : 'No se pudo quitar el fondo';
      await supabase
        .from('forma_trabajos')
        .update({ estado: 'error', error: mensaje, actualizado_en: new Date().toISOString() })
        .eq('id', trabajoId)
        .eq('estado', 'pendiente');
    },
  );
  return { trabajoId, repetido: false };
}

async function ejecutarSegmentacion(
  supabase: SupabaseClient,
  tenantId: string,
  activoId: string,
  trabajoId: string,
  hash: string,
  ruta: string,
) {
  const marca = new Date().toISOString();
  const { data: tomado } = await supabase
    .from('forma_trabajos')
    .update({ estado: 'procesando', actualizado_en: marca })
    .eq('id', trabajoId)
    .eq('estado', 'pendiente')
    .select('id')
    .maybeSingle();
  if (!tomado) return;

  try {
    const original = await leerOriginal(supabase, ruta);
    const orientada = await orientar(original);
    const jpeg = await sharp(orientada.trabajo).jpeg({ quality: 85 }).toBuffer();
    const mascara = await segmentarEnTrabajador(jpeg);
    const png = await sharp(mascara, { raw: { width: 1024, height: 1024, channels: 1 } }).png().toBuffer();
    const destino = `${tenantId}/${activoId}/trabajos/${trabajoId}.png`;
    const carga = await supabase.storage.from(BALDE).upload(destino, png, { contentType: 'image/png', upsert: false });
    if (carga.error) throw new Error('No se pudo guardar la selección');
    const { data: vigente } = await supabase.from('forma_trabajos').select('estado').eq('id', trabajoId).maybeSingle();
    if (vigente?.estado === 'cancelado') {
      await supabase.storage.from(BALDE).remove([destino]);
      return;
    }
    await supabase
      .from('forma_trabajos')
      .update({ estado: 'listo', ruta_resultado: destino, error: null, actualizado_en: new Date().toISOString() })
      .eq('id', trabajoId)
      .eq('hash', hash);
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'No se pudo quitar el fondo';
    await supabase
      .from('forma_trabajos')
      .update({ estado: 'error', error: mensaje, actualizado_en: new Date().toISOString() })
      .eq('id', trabajoId)
      .in('estado', ['pendiente', 'procesando']);
  }
}

export async function leerTrabajo(supabase: SupabaseClient, trabajoId: string) {
  const { data } = await supabase
    .from('forma_trabajos')
    .select('id, estado, error, ruta_resultado')
    .eq('id', trabajoId)
    .maybeSingle();
  if (!data) return null;
  if (data.estado !== 'listo' || !data.ruta_resultado) {
    return { estado: data.estado as string, error: (data.error as string | null) ?? null };
  }
  const { data: archivo } = await supabase.storage.from(BALDE).download(data.ruta_resultado as string);
  if (!archivo) return { estado: 'error', error: 'No se encontró la selección' };
  const png = Buffer.from(await archivo.arrayBuffer());
  const crudo = await sharp(png).grayscale().raw().toBuffer();
  if (crudo.length !== 1024 * 1024) return { estado: 'error', error: 'La máscara está incompleta' };
  return { estado: 'listo', error: null, mascara: crudo.toString('base64') };
}

export async function cancelarTrabajo(supabase: SupabaseClient, trabajoId: string) {
  await supabase
    .from('forma_trabajos')
    .update({ estado: 'cancelado', actualizado_en: new Date().toISOString() })
    .eq('id', trabajoId)
    .in('estado', ['pendiente', 'procesando']);
}

function fondoValido(valor: string): valor is FondoForma {
  return valor === 'original' || valor === 'white' || valor === 'transparent';
}

export async function guardarRevision(
  supabase: SupabaseClient,
  tenantId: string,
  activoId: string,
  coincidencia: string,
  receta: { fondo: string; giro: number; centrado: boolean; margen: number; ancho: number; alto: number; mascara: Buffer | null },
) {
  const { data: activo } = await supabase.from('forma_activos').select('id, hash, ruta').eq('id', activoId).maybeSingle();
  if (!activo) throw new Error('La fotografía no pertenece a este comercio');
  if (coincidencia && coincidencia !== activo.hash) throw new Error('La fotografía cambió. Volvé a abrir el editor');
  if (!fondoValido(receta.fondo)) throw new Error('El fondo no es válido');
  const completa: RecetaForma = {
    fondo: receta.fondo,
    giro: receta.giro,
    centrado: receta.centrado,
    margen: receta.margen,
    ancho: receta.ancho,
    alto: receta.alto,
    mascara: receta.fondo === 'original' ? null : receta.mascara,
  };
  const original = await leerOriginal(supabase, activo.ruta as string);
  const compuesto = await componer(original, completa);
  const vista = (await derivarBuffer(compuesto)).ficha;

  let rutaMascara: string | null = null;
  const revisionId = randomUUID();
  if (completa.mascara) {
    rutaMascara = `${tenantId}/${activoId}/revisiones/${revisionId}.png`;
    const carga = await supabase.storage.from(BALDE).upload(rutaMascara, completa.mascara, {
      contentType: 'image/png',
      upsert: false,
    });
    if (carga.error) throw new Error('No se pudo guardar la selección');
  }

  const { data: ultima } = await supabase
    .from('forma_revisiones')
    .select('numero')
    .eq('activo_id', activoId)
    .order('numero', { ascending: false })
    .limit(1)
    .maybeSingle();
  const numero = ((ultima?.numero as number | undefined) ?? 0) + 1;
  const { error } = await supabase.from('forma_revisiones').insert({
    id: revisionId,
    tenant_id: tenantId,
    activo_id: activoId,
    numero,
    fondo: completa.fondo,
    giro: completa.giro,
    centrado: completa.centrado,
    margen: completa.margen,
    ancho: completa.ancho,
    alto: completa.alto,
    hash_mascara: completa.mascara ? hashDe(completa.mascara) : null,
    ruta_mascara: rutaMascara,
  });
  if (error) {
    if (rutaMascara) await supabase.storage.from(BALDE).remove([rutaMascara]);
    throw new Error('No se pudo guardar la edición');
  }
  return { revisionId, numero, vista };
}

export async function componerRevision(supabase: SupabaseClient, tenantId: string, activoId: string, revisionId: string) {
  const { data: revision } = await supabase
    .from('forma_revisiones')
    .select('id, activo_id, fondo, giro, centrado, margen, ancho, alto, ruta_mascara, foto_id')
    .eq('id', revisionId)
    .maybeSingle();
  if (!revision || revision.activo_id !== activoId) throw new Error('La revisión no está disponible para este comercio');
  if (revision.foto_id) throw new Error('Esta revisión ya fue confirmada');
  const { data: activo } = await supabase.from('forma_activos').select('ruta, tenant_id').eq('id', activoId).maybeSingle();
  if (!activo || activo.tenant_id !== tenantId) throw new Error('La fotografía no pertenece a este comercio');
  let mascara: Buffer | null = null;
  if (revision.ruta_mascara) {
    const { data } = await supabase.storage.from(BALDE).download(revision.ruta_mascara as string);
    if (!data) throw new Error('No se encontró la selección');
    mascara = Buffer.from(await data.arrayBuffer());
  }
  const original = await leerOriginal(supabase, activo.ruta as string);
  return componer(original, {
    fondo: revision.fondo as FondoForma,
    giro: revision.giro as number,
    centrado: revision.centrado as boolean,
    margen: revision.margen as number,
    ancho: revision.ancho as number,
    alto: revision.alto as number,
    mascara,
  });
}

export async function limpiarBorradores(supabase: SupabaseClient, tenantId: string) {
  const limite = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: viejos } = await supabase
    .from('forma_activos')
    .select('id, ruta, creado_en')
    .lt('creado_en', limite)
    .limit(20);
  for (const activo of viejos ?? []) {
    const { data: ligada } = await supabase
      .from('forma_revisiones')
      .select('id')
      .eq('activo_id', activo.id)
      .not('foto_id', 'is', null)
      .limit(1);
    if (ligada?.length) continue;
    const { data: vivo } = await supabase
      .from('forma_trabajos')
      .select('id')
      .eq('activo_id', activo.id)
      .in('estado', ['pendiente', 'procesando'])
      .limit(1);
    if (vivo?.length) continue;
    const { data: rutas } = await supabase.from('forma_revisiones').select('ruta_mascara').eq('activo_id', activo.id);
    const borrar = [activo.ruta as string, ...(rutas ?? []).map((fila) => fila.ruta_mascara as string)].filter(Boolean);
    await supabase.storage.from(BALDE).remove(borrar);
    await supabase.from('forma_activos').delete().eq('id', activo.id).eq('tenant_id', tenantId);
  }
}
