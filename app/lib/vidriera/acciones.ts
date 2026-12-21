'use server';

import { revalidatePath } from 'next/cache';
import sharp from 'sharp';
import { createClient } from '@/lib/supabase/server';
import { slugValido } from './texto';
import { normalizarTelefono } from './telefono';

export type VidrieraGuardada = {
  activa: boolean;
  nombre: string;
  slug: string;
  descripcion: string;
  contacto: string;
  whatsapp: string;
  pais: string | null;
  horarios: string;
  mostrarPrecio: boolean;
  mostrarCantidad: boolean;
  sinStock: 'mostrar' | 'ocultar';
  ocultarSinFoto: boolean;
  logo: boolean;
  clave: string;
};

type Resultado = { error?: string; paisDetectado?: string; guardado?: VidrieraGuardada };

async function dueno() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, error: 'Tenés que iniciar sesión.' as const, tenantId: null };
  const { data: perfil } = await supabase.from('users').select('tenant_id, rol').eq('id', user.id).single();
  if (!perfil || perfil.rol !== 'dueno') return { supabase, error: 'La vidriera la prepara el dueño.' as const, tenantId: null };
  return { supabase, error: null, tenantId: perfil.tenant_id as string };
}

function texto(formulario: FormData, campo: string, maximo: number) {
  return String(formulario.get(campo) ?? '').trim().slice(0, maximo);
}

export async function guardarVidriera(formulario: FormData): Promise<Resultado> {
  try {
    return await persistirVidriera(formulario);
  } catch {
    return { error: 'No se pudo guardar la vidriera. Los datos del formulario se conservan.' };
  }
}

async function persistirVidriera(formulario: FormData): Promise<Resultado> {
  const sesion = await dueno();
  if (sesion.error || !sesion.tenantId) return { error: sesion.error ?? 'No se pudo guardar.' };

  const nombre = texto(formulario, 'nombre', 80);
  const slug = texto(formulario, 'slug', 40).toLowerCase();
  const descripcion = texto(formulario, 'descripcion', 500);
  const contacto = texto(formulario, 'contacto', 160);
  const horarios = texto(formulario, 'horarios', 200);
  const entradaWhatsapp = texto(formulario, 'whatsapp', 40);
  const paisIngresado = texto(formulario, 'pais', 2).toUpperCase();
  const paisElegido = formulario.get('pais_elegido') === 'si';
  const sinStock = texto(formulario, 'sin_stock', 20);
  if (!nombre) return { error: 'Falta el nombre comercial.' };
  if (!slugValido(slug)) return { error: 'El enlace tiene que usar letras, números y guiones, entre 3 y 40 caracteres.' };
  if (sinStock !== 'mostrar' && sinStock !== 'ocultar') return { error: 'Elegí qué hacer cuando no hay stock.' };

  const { data: actual } = await sesion.supabase.from('vidrieras').select('logo_ruta, slug, whatsapp, whatsapp_pais').eq('tenant_id', sesion.tenantId).maybeSingle();
  let whatsapp = '';
  let pais: string | null = null;
  if (!entradaWhatsapp) {
    whatsapp = '';
    pais = paisElegido && paisIngresado ? paisIngresado : null;
  } else if (!paisElegido) {
    const digitos = entradaWhatsapp.replace(/\D/g, '');
    if (actual?.whatsapp && !actual.whatsapp_pais && digitos === actual.whatsapp) {
      whatsapp = actual.whatsapp;
      pais = null;
    } else {
      return { error: 'Elegí el país del WhatsApp antes de guardar el número.' };
    }
  } else {
    const normalizado = normalizarTelefono(entradaWhatsapp, paisIngresado);
    if ('error' in normalizado) return { error: normalizado.error, paisDetectado: normalizado.paisDetectado };
    whatsapp = normalizado.numero;
    pais = normalizado.pais;
  }
  let logo = actual?.logo_ruta ?? null;
  const archivo = formulario.get('logo');
  if (archivo instanceof File && archivo.size > 0) {
    if (archivo.size > 4_000_000) return { error: 'El logotipo supera 4 MB.' };
    const webp = await sharp(Buffer.from(await archivo.arrayBuffer()))
      .rotate()
      .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    if (webp.length > 900_000) return { error: 'El logotipo quedó demasiado pesado. Probá con otra imagen.' };
    const ruta = `${sesion.tenantId}/vidriera/logo.webp`;
    await sesion.supabase.storage.from('prendas').remove([ruta]);
    const subida = await sesion.supabase.storage.from('prendas').upload(ruta, webp, { contentType: 'image/webp' });
    if (subida.error) return { error: 'No se pudo guardar el logotipo.' };
    logo = ruta;
  }

  const fila = {
    tenant_id: sesion.tenantId,
    activa: formulario.get('activa') === 'si',
    nombre_comercial: nombre,
    slug,
    descripcion,
    contacto,
    whatsapp,
    whatsapp_pais: pais,
    horarios,
    mostrar_precio: formulario.get('mostrar_precio') === 'si',
    mostrar_cantidad: formulario.get('mostrar_cantidad') === 'si',
    ocultar_sin_foto: formulario.get('ocultar_sin_foto') === 'si',
    sin_stock: sinStock,
    logo_ruta: logo,
    updated_at: new Date().toISOString(),
  };
  const columnas = 'activa, nombre_comercial, slug, descripcion, contacto, whatsapp, whatsapp_pais, horarios, mostrar_precio, mostrar_cantidad, ocultar_sin_foto, sin_stock, logo_ruta, updated_at';
  const { data: guardada, error } = actual
    ? await sesion.supabase.from('vidrieras').update(fila).eq('tenant_id', sesion.tenantId).select(columnas).single()
    : await sesion.supabase.from('vidrieras').insert(fila).select(columnas).single();
  if (error || !guardada) {
    if (error?.code === '23505') return { error: 'Ese enlace ya lo usa otro comercio.' };
    return { error: 'No se pudo guardar la vidriera.' };
  }

  revalidatePath('/app/vidriera');
  revalidatePath(`/tienda/${guardada.slug}`);
  if (actual?.slug && actual.slug !== guardada.slug) revalidatePath(`/tienda/${actual.slug}`);
  return {
    guardado: {
      activa: guardada.activa,
      nombre: guardada.nombre_comercial,
      slug: guardada.slug,
      descripcion: guardada.descripcion,
      contacto: guardada.contacto,
      whatsapp: guardada.whatsapp,
      pais: guardada.whatsapp_pais,
      horarios: guardada.horarios,
      mostrarPrecio: guardada.mostrar_precio,
      mostrarCantidad: guardada.mostrar_cantidad,
      ocultarSinFoto: guardada.ocultar_sin_foto,
      sinStock: guardada.sin_stock === 'ocultar' ? 'ocultar' : 'mostrar',
      logo: Boolean(guardada.logo_ruta),
      clave: guardada.updated_at,
    },
  };
}

function idsPublicacion(formulario: FormData) {
  return formulario
    .getAll('id')
    .map((valor) => String(valor))
    .filter((id) => /^[0-9a-f-]{36}$/i.test(id));
}

export async function cambiarPublicacion(formulario: FormData): Promise<void> {
  const sesion = await dueno();
  if (sesion.error) return;
  const ids = idsPublicacion(formulario);
  if (ids.length === 0) return;
  const publicado = formulario.get('publicado') === 'si';
  await sesion.supabase
    .from('modelos')
    .update({
      oculto: !publicado,
      estado_publicacion: publicado ? 'listo' : 'oculto',
    })
    .in('id', ids);
  await refrescar(sesion.supabase);
}

export async function cambiarDestacado(formulario: FormData): Promise<void> {
  const sesion = await dueno();
  if (sesion.error) return;
  const id = String(formulario.get('id') ?? '');
  await sesion.supabase.from('modelos').update({ destacado: formulario.get('destacado') === 'si' }).eq('id', id);
  await refrescar(sesion.supabase);
}

export async function guardarReposicion(formulario: FormData): Promise<void> {
  const sesion = await dueno();
  if (sesion.error) return;
  const id = String(formulario.get('id') ?? '');
  const fecha = String(formulario.get('reposicion') ?? '');
  await sesion.supabase.from('modelos').update({ reposicion_prevista: fecha || null }).eq('id', id);
  await refrescar(sesion.supabase);
}

export async function moverModelo(formulario: FormData): Promise<void> {
  const sesion = await dueno();
  if (sesion.error) return;
  const id = String(formulario.get('id') ?? '');
  const direccion = formulario.get('direccion') === 'subir' ? -1 : 1;
  const { data } = await sesion.supabase.from('modelos').select('id, orden_vidriera, nombre').order('orden_vidriera').order('nombre');
  const lista = data ?? [];
  const indice = lista.findIndex((modelo) => modelo.id === id);
  const destino = indice + direccion;
  if (indice < 0 || destino < 0 || destino >= lista.length) return;
  const ordenada = [...lista];
  const [modelo] = ordenada.splice(indice, 1);
  ordenada.splice(destino, 0, modelo);
  for (let posicion = 0; posicion < ordenada.length; posicion += 1) {
    if (ordenada[posicion].orden_vidriera !== posicion) {
      await sesion.supabase.from('modelos').update({ orden_vidriera: posicion }).eq('id', ordenada[posicion].id);
    }
  }
  await refrescar(sesion.supabase);
}

async function refrescar(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data } = await supabase.from('vidrieras').select('slug').maybeSingle();
  revalidatePath('/app/vidriera');
  if (data?.slug) revalidatePath(`/tienda/${data.slug}`);
}
