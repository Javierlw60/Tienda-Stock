-- Seguridad de roles. No modifica 0001_init.sql.
-- Dueño: fiscal, configuración, empleados y operación.
-- Empleado: mercadería, stock, ventas y devoluciones de su tienda.
-- Nadie borra una tienda desde la API de la aplicación.

create table public.tenant_privado (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  direccion text,
  localidad text,
  cuit text,
  telefono text,
  condicion_fiscal public.cond_fiscal not null default 'monotributo'
);

insert into public.tenant_privado (tenant_id, direccion, localidad, cuit, telefono, condicion_fiscal)
select id, direccion, localidad, cuit, telefono, condicion_fiscal
  from public.tenants;

alter table public.tenants
  drop column direccion,
  drop column localidad,
  drop column cuit,
  drop column telefono,
  drop column condicion_fiscal;

create or replace function public.crear_reserva_tenant()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.tenant_privado (tenant_id) values (new.id);
  return new;
end $$;

create trigger trg_crear_reserva_tenant
  after insert on public.tenants
  for each row execute function public.crear_reserva_tenant();

create or replace function public.current_tenant()
returns uuid
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select tenant_id from public.users where id = auth.uid()
$$;

create or replace function public.current_rol()
returns public.rol_usuario
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select rol from public.users where id = auth.uid()
$$;

create or replace function public.set_codigo_pieza()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.codigo is null then
    select coalesce(max(codigo), 999) + 1
      into new.codigo
      from public.piezas
     where tenant_id = new.tenant_id;
  end if;
  if new.codigo < 1000 then
    raise exception 'El código de artículo debe ser >= 1000';
  end if;
  return new;
end $$;

create or replace function public.calc_precio_venta()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  coef numeric;
begin
  if new.llave_activa and new.coeficiente_particular is not null then
    coef := new.coeficiente_particular;
  else
    select coeficiente_global into coef
      from public.tenant_config
     where tenant_id = new.tenant_id;
  end if;
  new.precio_venta := round(new.precio_compra * (1 + coef / 100), 2);
  return new;
end $$;

create or replace function public.marcar_pieza_vendida()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  update public.piezas
     set estado = 'vendido',
         fecha_salida = current_date
   where id = new.pieza_id
     and tenant_id = new.tenant_id
     and estado in ('en_stock', 'en_oferta');
  if not found then
    raise exception 'La prenda no está disponible en esta tienda';
  end if;
  return new;
end $$;

create or replace function public.aplicar_devolucion()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.reingresa_a_stock then
    update public.piezas
       set estado = 'en_stock',
           fecha_salida = null
     where id = new.pieza_id
       and tenant_id = new.tenant_id;
  else
    update public.piezas
       set estado = 'merma'
     where id = new.pieza_id
       and tenant_id = new.tenant_id;
  end if;
  if not found then
    raise exception 'La prenda no pertenece a esta tienda';
  end if;
  return new;
end $$;

create or replace function public.proteger_identidad_usuario()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if new.id is distinct from old.id or new.tenant_id is distinct from old.tenant_id then
    raise exception 'No se puede cambiar la identidad ni la tienda';
  end if;
  if public.current_rol() is distinct from 'dueno' then
    if old.id is distinct from auth.uid()
       or new.rol is distinct from old.rol
       or new.email is distinct from old.email
       or new.activo is distinct from old.activo then
      raise exception 'No se puede cambiar el rol ni los permisos';
    end if;
  elsif old.id = auth.uid() and new.rol is distinct from old.rol then
    raise exception 'No se puede cambiar el propio rol';
  end if;
  return new;
end $$;

create trigger trg_proteger_identidad_usuario
  before update on public.users
  for each row execute function public.proteger_identidad_usuario();

create or replace function public.proteger_pieza()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'UPDATE'
     and (new.id is distinct from old.id
       or new.tenant_id is distinct from old.tenant_id
       or new.codigo is distinct from old.codigo) then
    raise exception 'No se puede cambiar la identidad de la prenda';
  end if;
  if coalesce(auth.role(), '') is distinct from 'service_role'
     and public.current_rol() is distinct from 'dueno' then
    if tg_op = 'INSERT' then
      new.coeficiente_particular := null;
      new.llave_activa := false;
    elsif new.coeficiente_particular is distinct from old.coeficiente_particular
       or new.llave_activa is distinct from old.llave_activa then
      raise exception 'Solo el dueño puede cambiar coeficientes';
    end if;
  end if;
  return new;
end $$;

create trigger trg_a_proteger_pieza
  before insert or update on public.piezas
  for each row execute function public.proteger_pieza();

create or replace function public.exigir_mismo_tenant_venta()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if coalesce(auth.role(), '') is distinct from 'service_role'
     and new.tenant_id is distinct from public.current_tenant() then
    raise exception 'La venta no pertenece a esta tienda';
  end if;
  if not exists (
    select 1 from public.users
     where id = new.vendedor_id and tenant_id = new.tenant_id
  ) then
    raise exception 'El vendedor no pertenece a esta tienda';
  end if;
  return new;
end $$;

create trigger trg_exigir_tenant_venta
  before insert or update on public.ventas
  for each row execute function public.exigir_mismo_tenant_venta();

create or replace function public.exigir_mismo_tenant_item()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if coalesce(auth.role(), '') is distinct from 'service_role'
     and new.tenant_id is distinct from public.current_tenant() then
    raise exception 'El ítem no pertenece a esta tienda';
  end if;
  if not exists (
    select 1 from public.ventas
     where id = new.venta_id and tenant_id = new.tenant_id
  ) then
    raise exception 'La venta no pertenece a esta tienda';
  end if;
  if not exists (
    select 1 from public.piezas
     where id = new.pieza_id and tenant_id = new.tenant_id
  ) then
    raise exception 'La prenda no pertenece a esta tienda';
  end if;
  return new;
end $$;

create trigger trg_exigir_tenant_item
  before insert or update on public.venta_items
  for each row execute function public.exigir_mismo_tenant_item();

create or replace function public.exigir_mismo_tenant_devolucion()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if coalesce(auth.role(), '') is distinct from 'service_role'
     and new.tenant_id is distinct from public.current_tenant() then
    raise exception 'La devolución no pertenece a esta tienda';
  end if;
  if not exists (
    select 1 from public.ventas
     where id = new.venta_id and tenant_id = new.tenant_id
  ) or not exists (
    select 1 from public.piezas
     where id = new.pieza_id and tenant_id = new.tenant_id
  ) then
    raise exception 'La devolución mezcla datos de otra tienda';
  end if;
  return new;
end $$;

create trigger trg_exigir_tenant_devolucion
  before insert or update on public.devoluciones
  for each row execute function public.exigir_mismo_tenant_devolucion();

alter table public.tenant_privado enable row level security;
alter table public.tenants force row level security;
alter table public.tenant_privado force row level security;
alter table public.tenant_config force row level security;
alter table public.users force row level security;
alter table public.piezas force row level security;
alter table public.coeficiente_historial force row level security;
alter table public.ventas force row level security;
alter table public.venta_items force row level security;
alter table public.devoluciones force row level security;
alter table public.cierres_turno force row level security;
alter table public.alertas force row level security;

drop policy if exists tenant_own on public.tenants;
drop policy if exists config_own on public.tenant_config;
drop policy if exists config_write_dueno on public.tenant_config;
drop policy if exists users_own on public.users;
drop policy if exists users_write_dueno on public.users;
drop policy if exists piezas_own on public.piezas;
drop policy if exists coef_hist_own on public.coeficiente_historial;
drop policy if exists ventas_own on public.ventas;
drop policy if exists venta_items_own on public.venta_items;
drop policy if exists devoluciones_own on public.devoluciones;
drop policy if exists cierres_own on public.cierres_turno;
drop policy if exists alertas_own on public.alertas;

create policy tenants_select on public.tenants
  for select to authenticated
  using (id = public.current_tenant());

create policy tenants_update on public.tenants
  for update to authenticated
  using (id = public.current_tenant() and public.current_rol() = 'dueno')
  with check (id = public.current_tenant() and public.current_rol() = 'dueno');

create policy privado_select on public.tenant_privado
  for select to authenticated
  using (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

create policy privado_update on public.tenant_privado
  for update to authenticated
  using (tenant_id = public.current_tenant() and public.current_rol() = 'dueno')
  with check (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

create policy config_select on public.tenant_config
  for select to authenticated
  using (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

create policy config_update on public.tenant_config
  for update to authenticated
  using (tenant_id = public.current_tenant() and public.current_rol() = 'dueno')
  with check (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

create policy users_select on public.users
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy users_update on public.users
  for update to authenticated
  using (
    tenant_id = public.current_tenant()
    and (public.current_rol() = 'dueno' or id = auth.uid())
  )
  with check (
    tenant_id = public.current_tenant()
    and (public.current_rol() = 'dueno' or id = auth.uid())
  );

create policy users_delete on public.users
  for delete to authenticated
  using (
    tenant_id = public.current_tenant()
    and public.current_rol() = 'dueno'
    and id <> auth.uid()
  );

create policy piezas_select on public.piezas
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy piezas_insert on public.piezas
  for insert to authenticated
  with check (tenant_id = public.current_tenant());

create policy piezas_update on public.piezas
  for update to authenticated
  using (tenant_id = public.current_tenant())
  with check (tenant_id = public.current_tenant());

create policy coef_select on public.coeficiente_historial
  for select to authenticated
  using (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

create policy coef_insert on public.coeficiente_historial
  for insert to authenticated
  with check (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

create policy ventas_select on public.ventas
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy ventas_insert on public.ventas
  for insert to authenticated
  with check (tenant_id = public.current_tenant());

create policy ventas_update on public.ventas
  for update to authenticated
  using (tenant_id = public.current_tenant() and public.current_rol() = 'dueno')
  with check (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

create policy items_select on public.venta_items
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy items_insert on public.venta_items
  for insert to authenticated
  with check (tenant_id = public.current_tenant());

create policy devoluciones_select on public.devoluciones
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy devoluciones_insert on public.devoluciones
  for insert to authenticated
  with check (tenant_id = public.current_tenant());

create policy cierres_select on public.cierres_turno
  for select to authenticated
  using (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

create policy cierres_insert on public.cierres_turno
  for insert to authenticated
  with check (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

create policy alertas_select on public.alertas
  for select to authenticated
  using (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

create policy alertas_update on public.alertas
  for update to authenticated
  using (tenant_id = public.current_tenant() and public.current_rol() = 'dueno')
  with check (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

grant select (id, nombre_local, logo_url, created_at) on public.tenants to authenticated;
grant update (nombre_local, logo_url) on public.tenants to authenticated;
grant select, update on public.tenant_privado to authenticated;
grant select, update on public.tenant_config to authenticated;
grant select, update, delete on public.users to authenticated;
grant select, insert, update on public.piezas to authenticated;
grant select, insert on public.coeficiente_historial to authenticated;
grant select, insert, update on public.ventas to authenticated;
grant select, insert on public.venta_items to authenticated;
grant select, insert on public.devoluciones to authenticated;
grant select, insert on public.cierres_turno to authenticated;
grant select, update on public.alertas to authenticated;

do $$
declare
  firma regprocedure;
begin
  for firma in
    select p.oid::regprocedure
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
  loop
    execute format('revoke all on function %s from public, anon', firma);
    execute format('grant execute on function %s to authenticated, service_role', firma);
  end loop;
end $$;
