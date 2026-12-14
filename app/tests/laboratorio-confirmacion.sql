-- Integridad de una confirmación. Termina en rollback: no deja comercios ni consultas.
begin;

insert into public.tenants (id, nombre_local) values
  ('11111111-1111-4111-8111-111111111101', 'Confirmación A'),
  ('22222222-2222-4222-8222-222222222202', 'Confirmación B');

insert into auth.users (id, email, is_sso_user, is_anonymous) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', 'confirmacion-a@tienda-stock.test', false, false),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', 'confirmacion-b@tienda-stock.test', false, false);

insert into public.users (id, tenant_id, email, nombre, apellido, rol) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '11111111-1111-4111-8111-111111111101', 'confirmacion-a@tienda-stock.test', 'A', 'Test', 'dueno'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', '22222222-2222-4222-8222-222222222202', 'confirmacion-b@tienda-stock.test', 'B', 'Test', 'dueno');

insert into public.laboratorio_modelos (id, tenant_id, nombre, conjunto, presencia) values
  ('c1111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111101', 'Primero', 'calibracion', 'catalogo'),
  ('c2222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111101', 'Segundo', 'calibracion', 'catalogo'),
  ('c3333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111101', 'Tercero', 'calibracion', 'catalogo'),
  ('c4444444-4444-4444-8444-444444444444', '11111111-1111-4111-8111-111111111101', 'Cuarto', 'calibracion', 'catalogo'),
  ('c5555555-5555-4555-8555-555555555555', '11111111-1111-4111-8111-111111111101', 'Quinto', 'calibracion', 'catalogo'),
  ('c6666666-6666-4666-8666-666666666666', '11111111-1111-4111-8111-111111111101', 'Fuera de la lista', 'calibracion', 'catalogo'),
  ('c7777777-7777-4777-8777-777777777777', '22222222-2222-4222-8222-222222222202', 'Otro comercio', 'calibracion', 'catalogo');

insert into public.laboratorio_pruebas (
  id, tenant_id, conjunto, candidatos, ms_decodificacion, ms_extraccion, ms_busqueda, ms_total, estado
)
select id, '11111111-1111-4111-8111-111111111101', 'calibracion',
  '[
    {"modeloId":"c1111111-1111-4111-8111-111111111111"},
    {"modeloId":"c2222222-2222-4222-8222-222222222222"},
    {"modeloId":"c3333333-3333-4333-8333-333333333333"},
    {"modeloId":"c4444444-4444-4444-8444-444444444444"},
    {"modeloId":"c5555555-5555-4555-8555-555555555555"}
  ]'::jsonb,
  0, 0, 0, 0, 'pendiente'
from (values
  ('d1111111-1111-4111-8111-111111111111'::uuid),
  ('d2222222-2222-4222-8222-222222222222'::uuid),
  ('d3333333-3333-4333-8333-333333333333'::uuid),
  ('d4444444-4444-4444-8444-444444444444'::uuid)
) as pruebas(id);

set local role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', true);
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01","role":"authenticated"}', true);

update public.laboratorio_pruebas
set estado = 'cerrada', ninguna = false, modelo_elegido_id = 'c2222222-2222-4222-8222-222222222222'
where id = 'd1111111-1111-4111-8111-111111111111' and estado = 'pendiente';

do $$
declare
  elegido uuid;
  n int;
begin
  select modelo_elegido_id into elegido
  from public.laboratorio_pruebas
  where id = 'd1111111-1111-4111-8111-111111111111' and estado = 'cerrada';
  if elegido is distinct from 'c2222222-2222-4222-8222-222222222222'::uuid then
    raise exception 'No persistió el segundo candidato: %', elegido;
  end if;

  update public.laboratorio_pruebas
  set estado = 'cerrada', ninguna = false, modelo_elegido_id = 'c1111111-1111-4111-8111-111111111111'
  where id = 'd1111111-1111-4111-8111-111111111111' and estado = 'pendiente';
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'La confirmación duplicada modificó % filas', n;
  end if;

  select modelo_elegido_id into elegido
  from public.laboratorio_pruebas
  where id = 'd1111111-1111-4111-8111-111111111111';
  if elegido is distinct from 'c2222222-2222-4222-8222-222222222222'::uuid then
    raise exception 'La duplicada reemplazó el identificador por %', elegido;
  end if;
end $$;

do $$
begin
  update public.laboratorio_pruebas
  set estado = 'cerrada', ninguna = false, modelo_elegido_id = 'c6666666-6666-4666-8666-666666666666'
  where id = 'd2222222-2222-4222-8222-222222222222' and estado = 'pendiente';
  raise exception 'Aceptó un modelo que la consulta no devolvió';
exception
  when others then
    if sqlerrm <> 'El modelo elegido no está entre los candidatos de la consulta' then
      raise;
    end if;
end $$;

do $$
declare
  estado text;
begin
  select laboratorio_pruebas.estado into estado
  from public.laboratorio_pruebas
  where id = 'd2222222-2222-4222-8222-222222222222';
  if estado is distinct from 'pendiente' then
    raise exception 'El rechazo dejó la consulta en %', estado;
  end if;
end $$;

do $$
begin
  update public.laboratorio_pruebas
  set estado = 'cerrada', ninguna = false, modelo_elegido_id = 'c7777777-7777-4777-8777-777777777777'
  where id = 'd3333333-3333-4333-8333-333333333333' and estado = 'pendiente';
  raise exception 'Aceptó un modelo de otro comercio';
exception
  when others then
    if sqlerrm <> 'El modelo elegido es de otro comercio' then
      raise;
    end if;
end $$;

select set_config('request.jwt.claim.sub', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', true);
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02","role":"authenticated"}', true);

do $$
declare
  n int;
  vistas int;
begin
  update public.laboratorio_pruebas
  set estado = 'cerrada', ninguna = false, modelo_elegido_id = 'c7777777-7777-4777-8777-777777777777'
  where id = 'd4444444-4444-4444-8444-444444444444' and estado = 'pendiente';
  get diagnostics n = row_count;
  if n <> 0 then
    raise exception 'El otro comercio modificó % filas', n;
  end if;
  select count(*) into vistas from public.laboratorio_pruebas where id = 'd4444444-4444-4444-8444-444444444444';
  if vistas <> 0 then
    raise exception 'El otro comercio pudo leer la consulta';
  end if;
end $$;

reset role;

do $$
declare
  estado text;
begin
  select laboratorio_pruebas.estado into estado
  from public.laboratorio_pruebas
  where id = 'd4444444-4444-4444-8444-444444444444';
  if estado is distinct from 'pendiente' then
    raise exception 'El aislamiento cerró la consulta ajena: %', estado;
  end if;
end $$;

do $$
begin
  update public.laboratorio_pruebas
  set estado = 'cerrada', ninguna = false, modelo_elegido_id = 'c1111111-1111-4111-8111-111111111111'
  where id = 'd1111111-1111-4111-8111-111111111111';
  raise exception 'El trigger aceptó una segunda confirmación';
exception
  when others then
    if sqlerrm <> 'La prueba ya está cerrada' then
      raise;
    end if;
end $$;

rollback;
