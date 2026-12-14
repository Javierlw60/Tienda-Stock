// Prueba la confirmación contra el PostgreSQL local. No toca fotos ni Supabase remoto.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const contenedor = 'supabase_db_tienda-stock-lab-local';
const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sql = readFileSync(path.join(repo, 'app/tests/laboratorio-confirmacion.sql'), 'utf8');

const comercioA = '11111111-1111-4111-8111-1111111111c1';
const comercioB = '22222222-2222-4222-8222-2222222222c2';
const usuarioA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa0c';
const primero = 'c1111111-1111-4111-8111-11111111110c';
const segundo = 'c2222222-2222-4222-8222-22222222220c';
const prueba = 'd5555555-5555-4555-8555-55555555550c';

function psql(texto) {
  return new Promise((resolve, reject) => {
    const hijo = spawn('docker', ['exec', '-i', contenedor, 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'], {
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    let salida = '';
    let error = '';
    hijo.stdout.on('data', (dato) => { salida += dato; });
    hijo.stderr.on('data', (dato) => { error += dato; });
    hijo.on('close', (codigo) => {
      if (codigo === 0) resolve(salida);
      else reject(new Error(error || salida));
    });
    hijo.stdin.end(texto);
  });
}

async function contar(tabla) {
  const texto = await psql(`select count(*) from public.${tabla};`);
  const linea = texto.split(/\r?\n/).map((item) => item.trim()).find((item) => /^\d+$/.test(item));
  if (!linea) throw new Error(`No se pudo contar ${tabla}`);
  return Number(linea);
}

function confirmar(modeloId) {
  return psql(`
begin;
set local role authenticated;
select set_config('request.jwt.claim.sub', '${usuarioA}', true);
select set_config('request.jwt.claims', '{"sub":"${usuarioA}","role":"authenticated"}', true);
do $$
declare
  n int;
begin
  update public.laboratorio_pruebas
  set estado = 'cerrada', ninguna = false, modelo_elegido_id = '${modeloId}'
  where id = '${prueba}' and estado = 'pendiente';
  get diagnostics n = row_count;
  if n <> 1 then
    raise exception 'confirmacion rechazada';
  end if;
end $$;
commit;
`);
}

const antes = {
  piezas: await contar('piezas'),
  fotos: await contar('laboratorio_fotos'),
  pruebas: await contar('laboratorio_pruebas'),
};

await psql(sql);
console.log('OK confirmación en una transacción: segundo candidato, duplicado, ajeno a la consulta y otro comercio');

try {
  await psql(`
insert into public.tenants (id, nombre_local) values
  ('${comercioA}', 'Concurrencia A'),
  ('${comercioB}', 'Concurrencia B');
insert into auth.users (id, email, is_sso_user, is_anonymous) values
  ('${usuarioA}', 'concurrencia-a@tienda-stock.test', false, false);
insert into public.users (id, tenant_id, email, nombre, apellido, rol) values
  ('${usuarioA}', '${comercioA}', 'concurrencia-a@tienda-stock.test', 'A', 'Test', 'dueno');
insert into public.laboratorio_modelos (id, tenant_id, nombre, conjunto, presencia) values
  ('${primero}', '${comercioA}', 'Primero', 'calibracion', 'catalogo'),
  ('${segundo}', '${comercioA}', 'Segundo', 'calibracion', 'catalogo');
insert into public.laboratorio_pruebas (
  id, tenant_id, conjunto, candidatos, ms_decodificacion, ms_extraccion, ms_busqueda, ms_total, estado
) values (
  '${prueba}', '${comercioA}', 'calibracion',
  '[{"modeloId":"${primero}"},{"modeloId":"${segundo}"}]'::jsonb,
  0, 0, 0, 0, 'pendiente'
);
`);

  const resultados = await Promise.allSettled([confirmar(primero), confirmar(segundo)]);
  const lectura = await psql(`
select estado, modelo_elegido_id::text
from public.laboratorio_pruebas
where id = '${prueba}';
`);
  const fila = lectura.split(/\r?\n/).map((item) => item.trim()).find((item) => item.startsWith('cerrada'));
  const partes = fila ? fila.split('|').map((item) => item.trim()) : [];
  const elegido = partes[1] ?? '';
  const unaSola = fila?.startsWith('cerrada') && (elegido === primero || elegido === segundo);
  const aceptadas = resultados.filter((item) => item.status === 'fulfilled').length;
  if (!unaSola || aceptadas !== 1) {
    console.error(`FALLO concurrencia: aceptadas ${aceptadas}, fila ${fila ?? 'ausente'}`);
    process.exitCode = 1;
  } else {
    console.log(`OK concurrencia: una confirmación persistida (${elegido === segundo ? 'segundo' : 'primero'}) y la otra rechazada`);
  }
} finally {
  await psql(`
delete from public.tenants where id in ('${comercioA}', '${comercioB}');
delete from auth.users where id = '${usuarioA}';
`);
}

const despues = {
  piezas: await contar('piezas'),
  fotos: await contar('laboratorio_fotos'),
  pruebas: await contar('laboratorio_pruebas'),
};
if (despues.piezas !== antes.piezas || despues.fotos !== antes.fotos || despues.pruebas !== antes.pruebas) {
  console.error(`FALLO quedaron datos de la prueba ${JSON.stringify({ antes, despues })}`);
  process.exit(1);
}
console.log(`OK inventario intacto: ${despues.piezas} piezas, ${despues.fotos} fotos, ${despues.pruebas} consultas`);
if (process.exitCode) process.exit(process.exitCode);
