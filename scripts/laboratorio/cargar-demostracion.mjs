// Carga idempotente de la demostración fotográfica en el laboratorio local.
// No borra prendas. No toca otro proyecto ni Supabase remoto.

import { createRequire } from 'node:module';
import { createHash, randomUUID } from 'node:crypto';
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
  let alineadas = 0;
  let fotos = 0;
  for (const prenda of DEMOSTRACION) {
    const { data: previa } = await supabase
      .from('ingresos')
      .select('clave, modelo_id, variante_id, piezas')
      .eq('clave', prenda.clave)
      .maybeSingle();
    if (previa) {
      const datos = await alinearDatos(previa, prenda);
      const foto = await sincronizarFoto(previa, prenda, perfil.tenant_id);
      if (datos) alineadas += 1;
      if (foto) fotos += 1;
      if (!datos && !foto) listas += 1;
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

  console.log(`Demostración lista: ${nuevas} ingresos nuevos, ${listas} sin cambios, ${alineadas} datos alineados, ${fotos} fotos actualizadas. No se borró mercadería.`);
}

async function alinearDatos(ingreso, prenda) {
  const { data: modelo } = await admin.from('modelos').select('nombre, categoria').eq('id', ingreso.modelo_id).maybeSingle();
  const { data: variante } = await admin.from('variantes').select('color').eq('id', ingreso.variante_id).maybeSingle();
  const { data: piezas } = await admin.from('piezas').select('nombre_generico, categoria, color').in('id', ingreso.piezas ?? []);
  const modeloDistinto = !modelo || modelo.nombre !== prenda.nombre || modelo.categoria !== prenda.categoria;
  const colorDistinto = !variante || variante.color !== prenda.color;
  const piezasDistintas = (piezas ?? []).some(
    (pieza) => pieza.nombre_generico !== prenda.nombre || pieza.categoria !== prenda.categoria || pieza.color !== prenda.color,
  );
  if (!modeloDistinto && !colorDistinto && !piezasDistintas) return false;

  const modeloNuevo = await admin.from('modelos').update({ nombre: prenda.nombre, categoria: prenda.categoria }).eq('id', ingreso.modelo_id);
  if (modeloNuevo.error) fallar(`No se pudo alinear el modelo de ${prenda.nombre}.`);
  const varianteNueva = await admin.from('variantes').update({ color: prenda.color }).eq('id', ingreso.variante_id);
  if (varianteNueva.error) fallar(`No se pudo alinear el color de ${prenda.nombre}.`);
  const piezasNuevas = await admin
    .from('piezas')
    .update({ nombre_generico: prenda.nombre, categoria: prenda.categoria, color: prenda.color })
    .in('id', ingreso.piezas ?? []);
  if (piezasNuevas.error) fallar(`No se pudo alinear las unidades de ${prenda.nombre}.`);
  return true;
}

function huella(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

async function sincronizarFoto(ingreso, prenda, tenantId) {
  const imagen = await optimizar(prenda.archivo);
  const { data: foto } = await supabase
    .from('fotografias')
    .select('id, ruta, ruta_mini')
    .eq('modelo_id', ingreso.modelo_id)
    .eq('principal', true)
    .maybeSingle();
  if (foto) {
    const existente = await admin.storage.from('prendas').download(foto.ruta);
    const actual = existente.data ? Buffer.from(await existente.data.arrayBuffer()) : null;
    if (actual && huella(actual) === huella(imagen.ficha)) return false;
  }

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
  if (foto?.ruta && foto.ruta !== ruta) await admin.storage.from('prendas').remove([foto.ruta, foto.ruta_mini]);
  return true;
}

cargar().catch((error) => fallar(error instanceof Error ? error.message : 'La demostración falló.'));
