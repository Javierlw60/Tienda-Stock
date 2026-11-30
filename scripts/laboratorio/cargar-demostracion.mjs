// Carga idempotente de la demostración fotográfica en el laboratorio local.
// No borra prendas. No toca otro proyecto ni Supabase remoto.

import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { appDir, leerEntornoLab } from './entorno.mjs';
import { DEMOSTRACION } from './demostracion.mjs';

const require = createRequire(path.join(appDir, 'package.json'));
const { createClient } = require('@supabase/supabase-js');
const sharp = require('sharp');

const env = leerEntornoLab();
const fotos = path.join(appDir, 'tests', 'archivos', 'laboratorio');
const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function fallar(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

async function optimizar(archivo) {
  const buffer = readFileSync(path.join(fotos, archivo));
  const base = sharp(buffer, { failOn: 'error' }).rotate();
  const ficha = await base.clone().resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const mini = await base.clone().resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
  const meta = await sharp(ficha).metadata();
  return { ficha, mini, ancho: meta.width ?? null, alto: meta.height ?? null, bytes: ficha.byteLength };
}

async function cargar() {
  const { error: errorSesion } = await supabase.auth.signInWithPassword({
    email: 'elena.alfa@tienda-stock.test',
    password: env.LAB_PASSWORD,
  });
  if (errorSesion) fallar(`No se pudo entrar al laboratorio: ${errorSesion.message}`);

  const { data: perfil, error: errorPerfil } = await supabase.from('users').select('tenant_id').limit(1).single();
  if (errorPerfil || !perfil) fallar('No se encontró la tienda de la sesión.');

  let nuevas = 0;
  let listas = 0;
  let restauradas = 0;
  for (const prenda of DEMOSTRACION) {
    const { data: previa } = await supabase.from('ingresos').select('clave, modelo_id, piezas').eq('clave', prenda.clave).maybeSingle();
    if (previa) {
      const reparada = await restaurarFoto(previa, prenda, perfil.tenant_id);
      if (reparada) restauradas += 1;
      else listas += 1;
      continue;
    }

    const imagen = await optimizar(prenda.archivo);
    const fotoId = randomUUID();
    const ruta = `${perfil.tenant_id}/${fotoId}/ficha.webp`;
    const rutaMini = `${perfil.tenant_id}/${fotoId}/mini.webp`;
    const cargaFicha = await supabase.storage.from('prendas').upload(ruta, imagen.ficha, { contentType: 'image/webp', upsert: false });
    if (cargaFicha.error) fallar(`No se pudo guardar la foto de ${prenda.nombre}.`);
    const cargaMini = await supabase.storage.from('prendas').upload(rutaMini, imagen.mini, { contentType: 'image/webp', upsert: false });
    if (cargaMini.error) {
      await supabase.storage.from('prendas').remove([ruta]);
      fallar(`No se pudo guardar la miniatura de ${prenda.nombre}.`);
    }

    const { error } = await supabase.rpc('ingresar_mercaderia', {
      p_clave: prenda.clave,
      p_modelo_id: null,
      p_nombre: prenda.nombre,
      p_categoria: prenda.categoria,
      p_marca: '',
      p_descripcion: '',
      p_talle: prenda.talle,
      p_color: prenda.color,
      p_cantidad: prenda.cantidad,
      p_precio_compra: prenda.costo,
      p_notas: 'Demostración fotográfica del laboratorio',
      p_ruta: ruta,
      p_ruta_mini: rutaMini,
      p_ancho: imagen.ancho,
      p_alto: imagen.alto,
      p_bytes: imagen.bytes,
    });
    if (error) {
      await supabase.storage.from('prendas').remove([ruta, rutaMini]);
      fallar(`No se pudo ingresar ${prenda.nombre}: ${error.message}`);
    }
    nuevas += 1;
  }

  console.log(`Demostración lista: ${nuevas} ingresos nuevos, ${listas} ya estaban, ${restauradas} fotos restauradas. No se borró mercadería.`);
}

async function restaurarFoto(ingreso, prenda, tenantId) {
  const { data: foto } = await supabase
    .from('fotografias')
    .select('id, ruta_mini')
    .eq('modelo_id', ingreso.modelo_id)
    .eq('principal', true)
    .maybeSingle();
  if (foto) {
    const existente = await admin.storage.from('prendas').download(foto.ruta_mini);
    if (!existente.error) return false;
  }

  const imagen = await optimizar(prenda.archivo);
  const fotoId = randomUUID();
  const ruta = `${tenantId}/${fotoId}/ficha.webp`;
  const rutaMini = `${tenantId}/${fotoId}/mini.webp`;
  const cargaFicha = await supabase.storage.from('prendas').upload(ruta, imagen.ficha, { contentType: 'image/webp', upsert: false });
  if (cargaFicha.error) fallar(`No se pudo restaurar la foto de ${prenda.nombre}.`);
  const cargaMini = await supabase.storage.from('prendas').upload(rutaMini, imagen.mini, { contentType: 'image/webp', upsert: false });
  if (cargaMini.error) {
    await supabase.storage.from('prendas').remove([ruta]);
    fallar(`No se pudo restaurar la miniatura de ${prenda.nombre}.`);
  }

  const datos = {
    ruta,
    ruta_mini: rutaMini,
    ancho: imagen.ancho,
    alto: imagen.alto,
    bytes: imagen.bytes,
    principal: true,
  };
  const cambio = foto
    ? await admin.from('fotografias').update(datos).eq('id', foto.id)
    : await admin.from('fotografias').insert({
        tenant_id: tenantId,
        modelo_id: ingreso.modelo_id,
        pieza_id: ingreso.piezas?.[0] ?? null,
        ...datos,
      });
  if (cambio.error) {
    await supabase.storage.from('prendas').remove([ruta, rutaMini]);
    fallar(`No se pudo asociar la foto de ${prenda.nombre}.`);
  }
  return true;
}

cargar().catch((error) => fallar(error instanceof Error ? error.message : 'La demostración falló.'));
