-- Laboratorio visual experimental. No modifica stock, piezas, modelos ni el bucket prendas.

create table if not exists public.laboratorio_modelos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 80),
  conjunto text not null check (conjunto in ('calibracion', 'evaluacion')),
  presencia text not null check (presencia in ('catalogo', 'parecida', 'fuera')),
  nota text not null default '' check (char_length(nota) <= 200),
  creado_en timestamptz not null default now()
);

create table if not exists public.laboratorio_fotos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  modelo_id uuid not null references public.laboratorio_modelos(id) on delete cascade,
  ruta text not null,
  ancho integer not null check (ancho > 0),
  alto integer not null check (alto > 0),
  bytes integer not null check (bytes > 0),
  descriptor jsonb not null,
  formato integer not null,
  extractor text not null,
  ms_decodificacion numeric not null,
  ms_extraccion numeric not null,
  creado_en timestamptz not null default now()
);

create table if not exists public.laboratorio_pruebas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  conjunto text not null check (conjunto in ('calibracion', 'evaluacion')),
  modelo_consultado_id uuid null references public.laboratorio_modelos(id) on delete set null,
  modelo_elegido_id uuid null references public.laboratorio_modelos(id) on delete set null,
  ninguna boolean not null default false,
  candidatos jsonb not null,
  ms_decodificacion numeric not null,
  ms_extraccion numeric not null,
  ms_busqueda numeric not null,
  ms_total numeric not null,
  heap_mb numeric null,
  error text null check (error is null or char_length(error) <= 300),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'cerrada')),
  creado_en timestamptz not null default now(),
  constraint laboratorio_prueba_cierre check (
    (estado = 'pendiente' and modelo_elegido_id is null and ninguna = false and error is null)
    or (estado = 'cerrada' and error is not null and modelo_elegido_id is null and ninguna = false)
    or (estado = 'cerrada' and error is null and ninguna = true and modelo_elegido_id is null)
    or (estado = 'cerrada' and error is null and ninguna = false and modelo_elegido_id is not null)
  )
);

create index if not exists laboratorio_modelos_tenant_idx on public.laboratorio_modelos (tenant_id);
create index if not exists laboratorio_fotos_tenant_idx on public.laboratorio_fotos (tenant_id);
create index if not exists laboratorio_fotos_modelo_idx on public.laboratorio_fotos (modelo_id);
create index if not exists laboratorio_pruebas_tenant_idx on public.laboratorio_pruebas (tenant_id);

alter table public.laboratorio_modelos enable row level security;
alter table public.laboratorio_fotos enable row level security;
alter table public.laboratorio_pruebas enable row level security;

create or replace function public.laboratorio_mismo_comercio(modelo uuid, comercio uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.laboratorio_modelos
    where id = modelo and tenant_id = comercio
  );
$$;

create or replace function public.laboratorio_modelo_guardar()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' and new.tenant_id is distinct from old.tenant_id then
    raise exception 'No se puede mover un modelo de prueba a otro comercio';
  end if;
  if tg_op = 'INSERT' and (
    select count(*) from public.laboratorio_modelos where tenant_id = new.tenant_id
  ) >= 30 then
    raise exception 'Este laboratorio acepta hasta 30 modelos de prueba por comercio';
  end if;
  return new;
end;
$$;

create or replace function public.laboratorio_foto_guardar()
returns trigger
language plpgsql
as $$
begin
  if not public.laboratorio_mismo_comercio(new.modelo_id, new.tenant_id) then
    raise exception 'La foto de prueba no pertenece a este comercio';
  end if;
  if new.ruta <> new.tenant_id::text || '/' || new.id::text || '.webp' then
    raise exception 'La ruta de la foto de prueba no coincide con el comercio';
  end if;
  if (
    select count(*) from public.laboratorio_fotos where modelo_id = new.modelo_id
  ) >= 6 then
    raise exception 'Cada modelo de prueba acepta hasta 6 fotografías';
  end if;
  return new;
end;
$$;

create or replace function public.laboratorio_prueba_guardar()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'UPDATE' then
    if old.estado = 'cerrada' then
      raise exception 'La prueba ya está cerrada';
    end if;
    if new.tenant_id is distinct from old.tenant_id
       or new.conjunto is distinct from old.conjunto
       or new.candidatos is distinct from old.candidatos
       or new.ms_decodificacion is distinct from old.ms_decodificacion
       or new.ms_extraccion is distinct from old.ms_extraccion
       or new.ms_busqueda is distinct from old.ms_busqueda
       or new.ms_total is distinct from old.ms_total
       or new.heap_mb is distinct from old.heap_mb
       or new.modelo_consultado_id is distinct from old.modelo_consultado_id
       or new.creado_en is distinct from old.creado_en
    then
      raise exception 'No se pueden alterar las mediciones de la prueba';
    end if;
  end if;
  if new.modelo_consultado_id is not null
     and not public.laboratorio_mismo_comercio(new.modelo_consultado_id, new.tenant_id) then
    raise exception 'La foto consultada es de otro comercio';
  end if;
  if new.modelo_elegido_id is not null
     and not public.laboratorio_mismo_comercio(new.modelo_elegido_id, new.tenant_id) then
    raise exception 'El modelo elegido es de otro comercio';
  end if;
  return new;
end;
$$;

drop trigger if exists laboratorio_modelo_guardar on public.laboratorio_modelos;
create trigger laboratorio_modelo_guardar
  before insert or update on public.laboratorio_modelos
  for each row execute function public.laboratorio_modelo_guardar();

drop trigger if exists laboratorio_foto_guardar on public.laboratorio_fotos;
create trigger laboratorio_foto_guardar
  before insert on public.laboratorio_fotos
  for each row execute function public.laboratorio_foto_guardar();

drop trigger if exists laboratorio_prueba_guardar on public.laboratorio_pruebas;
create trigger laboratorio_prueba_guardar
  before insert or update on public.laboratorio_pruebas
  for each row execute function public.laboratorio_prueba_guardar();

drop policy if exists laboratorio_modelos_select on public.laboratorio_modelos;
drop policy if exists laboratorio_modelos_insert on public.laboratorio_modelos;
drop policy if exists laboratorio_modelos_update on public.laboratorio_modelos;
drop policy if exists laboratorio_modelos_delete on public.laboratorio_modelos;
create policy laboratorio_modelos_select on public.laboratorio_modelos
  for select to authenticated using (tenant_id = public.current_tenant());
create policy laboratorio_modelos_insert on public.laboratorio_modelos
  for insert to authenticated with check (tenant_id = public.current_tenant());
create policy laboratorio_modelos_update on public.laboratorio_modelos
  for update to authenticated
  using (tenant_id = public.current_tenant())
  with check (tenant_id = public.current_tenant());
create policy laboratorio_modelos_delete on public.laboratorio_modelos
  for delete to authenticated using (tenant_id = public.current_tenant());

drop policy if exists laboratorio_fotos_select on public.laboratorio_fotos;
drop policy if exists laboratorio_fotos_insert on public.laboratorio_fotos;
drop policy if exists laboratorio_fotos_delete on public.laboratorio_fotos;
create policy laboratorio_fotos_select on public.laboratorio_fotos
  for select to authenticated using (tenant_id = public.current_tenant());
create policy laboratorio_fotos_insert on public.laboratorio_fotos
  for insert to authenticated with check (tenant_id = public.current_tenant());
create policy laboratorio_fotos_delete on public.laboratorio_fotos
  for delete to authenticated using (tenant_id = public.current_tenant());

drop policy if exists laboratorio_pruebas_select on public.laboratorio_pruebas;
drop policy if exists laboratorio_pruebas_insert on public.laboratorio_pruebas;
drop policy if exists laboratorio_pruebas_update on public.laboratorio_pruebas;
create policy laboratorio_pruebas_select on public.laboratorio_pruebas
  for select to authenticated using (tenant_id = public.current_tenant());
create policy laboratorio_pruebas_insert on public.laboratorio_pruebas
  for insert to authenticated with check (tenant_id = public.current_tenant());
create policy laboratorio_pruebas_update on public.laboratorio_pruebas
  for update to authenticated
  using (tenant_id = public.current_tenant() and estado = 'pendiente')
  with check (tenant_id = public.current_tenant() and estado = 'cerrada');

revoke all on public.laboratorio_modelos from public, anon;
revoke all on public.laboratorio_fotos from public, anon;
revoke all on public.laboratorio_pruebas from public, anon;
revoke all on function public.laboratorio_mismo_comercio(uuid, uuid) from public, anon, authenticated;
grant select, insert, update, delete on public.laboratorio_modelos to authenticated;
grant select, insert, delete on public.laboratorio_fotos to authenticated;
grant select, insert, update on public.laboratorio_pruebas to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('laboratorio-visual', 'laboratorio-visual', false, 1048576, array['image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = 1048576,
    allowed_mime_types = array['image/webp'];

drop policy if exists laboratorio_visual_leer on storage.objects;
drop policy if exists laboratorio_visual_cargar on storage.objects;
drop policy if exists laboratorio_visual_borrar on storage.objects;

create policy laboratorio_visual_leer on storage.objects
  for select to authenticated
  using (
    bucket_id = 'laboratorio-visual'
    and (storage.foldername(name))[1] = public.current_tenant()::text
  );

create policy laboratorio_visual_cargar on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'laboratorio-visual'
    and (storage.foldername(name))[1] = public.current_tenant()::text
  );

create policy laboratorio_visual_borrar on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'laboratorio-visual'
    and (storage.foldername(name))[1] = public.current_tenant()::text
  );

insert into supabase_migrations.schema_migrations (version, name)
values ('0007', 'laboratorio_visual')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
