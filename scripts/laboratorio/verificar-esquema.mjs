import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertLabUrl, } from './guard.mjs';
import { leerEntornoLab } from './entorno.mjs';

leerEntornoLab();

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const destino = path.join(repo, 'evidencias', 'laboratorio');
mkdirSync(destino, { recursive: true });

const consultas = [
  [
    'tablas',
    `select c.relname, c.relrowsecurity
       from pg_class c
       join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r'
      order by 1;`,
  ],
  [
    'funciones',
    `select p.proname, p.prosecdef
       from pg_proc p
       join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
      order by 1;`,
  ],
  [
    'triggers',
    `select event_object_table, trigger_name
       from information_schema.triggers
      where trigger_schema = 'public'
      order by 1, 2;`,
  ],
  [
    'indices',
    `select indexname, tablename
       from pg_indexes
      where schemaname = 'public'
      order by 2, 1;`,
  ],
  [
    'politicas',
    `select tablename, policyname, cmd, roles::text
       from pg_policies
      where schemaname = 'public'
      order by 1, 2;`,
  ],
  [
    'grants',
    `select grantee, table_name, privilege_type
       from information_schema.role_table_grants
      where table_schema = 'public'
        and grantee in ('anon', 'authenticated', 'service_role')
      order by 2, 1, 3;`,
  ],
  [
    'auth',
    `select to_regclass('auth.users') as auth_users, current_setting('server_version') as version;`,
  ],
];

const partes = [];
for (const [nombre, sql] of consultas) {
  const texto = execFileSync(
    'docker',
    [
      'exec',
      'supabase_db_tienda-stock-lab-local',
      'psql',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-c',
      sql,
    ],
    { encoding: 'utf8' }
  );
  partes.push(`## ${nombre}\n\n${texto}`);
}

const informe = partes.join('\n');
writeFileSync(path.join(destino, 'esquema.txt'), informe, 'utf8');
console.log(informe);
console.log('Informe de esquema escrito en evidencias/laboratorio/esquema.txt');

assertLabUrl('http://127.0.0.1:55441', 'comprobación final');
