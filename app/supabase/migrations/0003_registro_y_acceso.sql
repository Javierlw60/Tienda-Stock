-- Confirmación de alta, onboarding y protección del último dueño.
-- No modifica las migraciones anteriores.

alter table public.tenants
  add column onboarding_completo boolean not null default false;

update public.tenants set onboarding_completo = true;

grant select (onboarding_completo), update (onboarding_completo) on public.tenants to authenticated;

create or replace function public.completar_registro()
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  uid uuid := auth.uid();
  meta jsonb;
  correo text;
  confirmado timestamptz;
  existente uuid;
  nuevo uuid;
  nombre text;
  apellido text;
  local text;
begin
  if uid is null then
    raise exception 'No autenticado';
  end if;

  select u.email, u.email_confirmed_at, u.raw_user_meta_data
    into correo, confirmado, meta
    from auth.users u
   where u.id = uid;

  if confirmado is null then
    raise exception 'El correo no está confirmado';
  end if;

  select tenant_id into existente from public.users where id = uid;
  if existente is not null then
    return existente;
  end if;

  nombre := coalesce(meta->>'nombre', '');
  apellido := coalesce(meta->>'apellido', '');
  local := coalesce(meta->>'nombre_local', '');
  if nombre = '' or apellido = '' or local = '' or correo is null then
    raise exception 'Faltan datos del registro';
  end if;

  insert into public.tenants (nombre_local)
  values (local)
  returning id into nuevo;

  insert into public.tenant_config (tenant_id) values (nuevo);

  insert into public.users (id, tenant_id, email, nombre, apellido, rol)
  values (uid, nuevo, correo, nombre, apellido, 'dueno');

  return nuevo;
exception
  when unique_violation then
    select tenant_id into existente from public.users where id = uid;
    if existente is null then
      raise;
    end if;
    return existente;
end $$;

revoke all on function public.completar_registro() from public, anon;
grant execute on function public.completar_registro() to authenticated;

create or replace function public.proteger_identidad_usuario()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if new.activo = false and old.rol = 'dueno' and not exists (
    select 1
      from public.users
     where tenant_id = old.tenant_id
       and rol = 'dueno'
       and activo
       and id <> old.id
  ) then
    raise exception 'El comercio debe conservar un dueño activo';
  end if;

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
