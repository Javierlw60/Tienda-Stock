-- Se ejecuta dentro de una transacción que termina en ROLLBACK.
-- No deja comercios, usuarios ni fotos en el laboratorio.
begin;

insert into public.tenants (id, nombre_local) values
  ('11111111-1111-4111-8111-111111111111', 'Aislamiento visual A'),
  ('22222222-2222-4222-8222-222222222222', 'Aislamiento visual B');

insert into auth.users (id, email, is_sso_user, is_anonymous) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', 'aislamiento-a@tienda-stock.test', false, false),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'aislamiento-b@tienda-stock.test', false, false);

insert into public.users (id, tenant_id, email, nombre, apellido, rol) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', '11111111-1111-4111-8111-111111111111', 'aislamiento-a@tienda-stock.test', 'A', 'Test', 'dueno'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', '22222222-2222-4222-8222-222222222222', 'aislamiento-b@tienda-stock.test', 'B', 'Test', 'dueno');

insert into public.laboratorio_modelos (id, tenant_id, nombre, conjunto, presencia)
values ('cccccccc-cccc-4ccc-8ccc-ccccccccccc3', '22222222-2222-4222-8222-222222222222', 'Ajeno', 'evaluacion', 'catalogo');

set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', true);
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1","role":"authenticated"}', true);

insert into public.laboratorio_modelos (tenant_id, nombre, conjunto, presencia)
values ('11111111-1111-4111-8111-111111111111', 'Propio', 'calibracion', 'catalogo');

do $$
declare
  vistos int;
  ajenos int;
begin
  select count(*) into vistos from public.laboratorio_modelos;
  select count(*) into ajenos from public.laboratorio_modelos where nombre = 'Ajeno';
  if vistos <> 1 or ajenos <> 0 then
    raise exception 'Aislamiento falló: vistos %, ajenos %', vistos, ajenos;
  end if;
end $$;

do $$
begin
  insert into public.laboratorio_modelos (tenant_id, nombre, conjunto, presencia)
  values ('22222222-2222-4222-8222-222222222222', 'Intruso', 'calibracion', 'catalogo');
  raise exception 'El insert de otro comercio no fue rechazado';
exception
  when insufficient_privilege then
    null;
end $$;

rollback;
