import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const contenedor = 'supabase_db_tienda-stock-lab-local';
const base = 'tienda_devoluciones_prueba';

function psql(database, sql) {
  const hijo = spawnSync(
    'docker',
    ['exec', '-i', contenedor, 'psql', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1', '-q'],
    { input: sql, encoding: 'utf8' },
  );
  if (hijo.status !== 0) {
    throw new Error((hijo.stderr || hijo.stdout || 'psql').trim());
  }
  return hijo.stdout;
}

function consulta(sql) {
  const hijo = spawnSync(
    'docker',
    ['exec', '-i', contenedor, 'psql', '-U', 'postgres', '-d', base, '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
    { input: sql, encoding: 'utf8' },
  );
  if (hijo.status !== 0) throw new Error((hijo.stderr || hijo.stdout || 'psql').trim());
  return hijo.stdout.trim();
}

psql('postgres', `select pg_terminate_backend(pid) from pg_stat_activity where datname = '${base}';`);
psql('postgres', `drop database if exists ${base};`);
psql('postgres', `create database ${base};`);

psql(base, `
create schema if not exists supabase_migrations;
create table if not exists supabase_migrations.schema_migrations (
  version text primary key,
  name text
);
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
create or replace function auth.role() returns text language sql stable as $$
  select nullif(current_setting('request.jwt.claim.role', true), '')
$$;
create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key,
  name text,
  public boolean,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text,
  name text
);
create or replace function storage.foldername(name text) returns text[] language sql immutable as $$
  select string_to_array(name, '/')
$$;
do $$ begin
  create role authenticated nologin;
exception when duplicate_object then null;
end $$;
do $$ begin
  create role anon nologin;
exception when duplicate_object then null;
end $$;
do $$ begin
  create role service_role nologin;
exception when duplicate_object then null;
end $$;
`);

const migraciones = readdirSync(path.join(raiz, 'app', 'supabase', 'migrations'))
  .filter((nombre) => nombre.endsWith('.sql'))
  .sort();
for (const nombre of migraciones) {
  const sql = readFileSync(path.join(raiz, 'app', 'supabase', 'migrations', nombre), 'utf8');
  try {
    psql(base, sql);
  } catch (error) {
    throw new Error(`${nombre}: ${error.message}`);
  }
}

const prueba = readFileSync(path.join(raiz, 'scripts', 'laboratorio', 'probar-devoluciones.sql'), 'utf8');
let salida = '';
try {
  salida = consulta(prueba);
  if (!salida.includes('PRUEBAS_OK')) {
    throw new Error(salida || 'La prueba aislada no confirmó el resultado');
  }
  const preparada = consulta(`
    select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
    select set_config('request.jwt.claim.role', 'authenticated', false);
    select 'pieza=' || (public.ingresar_mercaderia(gen_random_uuid(), null, 'Simultanea', 'remera', '', '', 'M', 'negro', 1, 1000, '', null, null, null, null, null)->'piezaIds'->>0);
  `);
  const piezaId = preparada.split('\n').map((linea) => linea.trim()).find((linea) => linea.startsWith('pieza='))?.slice(6);
  if (!piezaId) throw new Error(`No se preparó la pieza simultánea: ${preparada}`);
  const ventaPrep = consulta(`
    select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
    select set_config('request.jwt.claim.role', 'authenticated', false);
    alter table public.piezas disable trigger trg_a_proteger_pieza;
    update public.piezas set precio_venta = 5000 where id = '${piezaId}';
    alter table public.piezas enable trigger trg_a_proteger_pieza;
    select public.confirmar_venta(
      gen_random_uuid(),
      jsonb_build_array(jsonb_build_object('piezaId', '${piezaId}', 'tipo', 'ninguno', 'valor', '')),
      'ninguno', 0,
      jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '5000.00', 'recibido', '5000.00'))
    )->>'id';
  `);
  const ventaId = ventaPrep.split('\n').map((linea) => linea.trim()).find((linea) => /^[0-9a-f-]{36}$/.test(linea) && linea !== piezaId && linea !== '11111111-1111-4111-8111-111111111111');
  if (!ventaId) throw new Error(`No se preparó la venta simultánea: ${ventaPrep}`);
  const neto = '5000.00';
  const llamada = (clave) => new Promise((resolve) => {
    const hijo = spawn(
      'docker',
      ['exec', '-i', contenedor, 'psql', '-U', 'postgres', '-d', base, '-v', 'ON_ERROR_STOP=1', '-t', '-A'],
    );
    let stderr = '';
    hijo.stderr.on('data', (parte) => { stderr += parte; });
    hijo.on('close', (status) => resolve({ status, stderr }));
    hijo.stdin.end(`
      select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false);
      select set_config('request.jwt.claim.role', 'authenticated', false);
      select public.confirmar_operacion_comercial(
        '${clave}', '${ventaId}', 'devolucion', 'otro', 'aceptada', 'Confirmacion simultanea', '',
        jsonb_build_array(jsonb_build_object('piezaId', '${piezaId}', 'destino', 'en_stock', 'observaciones', '')),
        jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '${neto}', 'estado', 'pendiente')),
        '[]'::jsonb, '[]'::jsonb
      );
    `);
  });
  const claveA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const claveB = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const [uno, dos] = await Promise.all([
    Promise.resolve().then(() => llamada(claveA)),
    Promise.resolve().then(() => llamada(claveB)),
  ]);
  const exitos = [uno, dos].filter((item) => item.status === 0).length;
  const aceptadas = consulta(`select count(*) from public.devoluciones where pieza_id = '${piezaId}' and decision = 'aceptada';`);
  if (exitos !== 1 || aceptadas !== '1') {
    throw new Error('Las confirmaciones simultáneas no dejaron una sola devolución');
  }
} finally {
  psql('postgres', `drop database if exists ${base};`);
}
console.log(salida);
