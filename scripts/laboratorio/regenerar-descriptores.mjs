// Reescribe los descriptores del laboratorio local con el extractor vigente.
// No borra filas, no toca los archivos del bucket y no habla con Supabase remoto.

import { createRequire } from 'node:module';
import path from 'node:path';
import { appDir, leerEntornoLab } from './entorno.mjs';
import { procesarFotoLaboratorio } from '../../app/lib/laboratorio/procesar.ts';

const require = createRequire(path.join(appDir, 'package.json'));
const { createClient } = require('@supabase/supabase-js');

const env = leerEntornoLab();
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function contar(tabla) {
  const { count, error } = await admin.from(tabla).select('*', { count: 'exact', head: true });
  if (error) {
    console.error(`No se pudo contar ${tabla}: ${error.message}`);
    process.exit(1);
  }
  return count ?? 0;
}

const antes = {
  piezas: await contar('piezas'),
  fotos: await contar('laboratorio_fotos'),
  modelos: await contar('laboratorio_modelos'),
};

const { data: fotos, error } = await admin
  .from('laboratorio_fotos')
  .select('id, ruta, formato, extractor')
  .order('creado_en');
if (error) {
  console.error(`No se pudieron leer las fotos: ${error.message}`);
  process.exit(1);
}

let actualizadas = 0;
for (const foto of fotos ?? []) {
  const bajada = await admin.storage.from('laboratorio-visual').download(foto.ruta);
  if (bajada.error || !bajada.data) {
    console.error(`No se pudo leer el archivo ${foto.id}. No se modificó esa fila.`);
    process.exit(1);
  }
  const buffer = Buffer.from(await bajada.data.arrayBuffer());
  const procesada = await procesarFotoLaboratorio(buffer);
  if (!procesada.ok) {
    console.error(`No se pudo describir ${foto.id}: ${procesada.detalle}. No se modificó esa fila.`);
    process.exit(1);
  }
  const { error: escritura } = await admin
    .from('laboratorio_fotos')
    .update({
      descriptor: procesada.valor.serializado,
      formato: procesada.valor.serializado.formato,
      extractor: procesada.valor.serializado.extractor,
      ms_decodificacion: procesada.valor.msDecodificacion,
      ms_extraccion: procesada.valor.msExtraccion,
    })
    .eq('id', foto.id);
  if (escritura) {
    console.error(`No se pudo actualizar ${foto.id}: ${escritura.message}`);
    process.exit(1);
  }
  actualizadas += 1;
  console.log(
    `${foto.id} ${foto.extractor} formato ${foto.formato} → ${procesada.valor.serializado.extractor} formato ${procesada.valor.serializado.formato} extracción ${procesada.valor.msExtraccion.toFixed(0)} ms`
  );
}

const despues = {
  piezas: await contar('piezas'),
  fotos: await contar('laboratorio_fotos'),
  modelos: await contar('laboratorio_modelos'),
};

if (despues.piezas !== antes.piezas || despues.fotos !== antes.fotos || despues.modelos !== antes.modelos) {
  console.error('Cambió la cantidad de filas. Revisar antes de seguir.');
  console.error(JSON.stringify({ antes, despues }));
  process.exit(1);
}

console.log(`Descriptores actualizados: ${actualizadas}. Piezas ${despues.piezas}, modelos ${despues.modelos}, fotos ${despues.fotos}.`);
