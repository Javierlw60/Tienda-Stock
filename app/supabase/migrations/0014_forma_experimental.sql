-- Forma experimental. Las fotografías históricas siguen publicables.
-- Una fotografía editada nace privada hasta que el ingreso la autoriza.

alter table public.fotografias
  add column publicar boolean not null default true;

create table public.forma_activos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  autor_id uuid not null references public.users(id),
  clave uuid not null,
  hash text not null,
  ancho integer not null check (ancho > 0),
  alto integer not null check (alto > 0),
  bytes integer not null check (bytes > 0),
  ruta text not null unique,
  creado_en timestamptz not null default now(),
  unique (tenant_id, clave)
);

create table public.forma_revisiones (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  activo_id uuid not null references public.forma_activos(id) on delete cascade,
  numero integer not null check (numero > 0),
  fondo text not null check (fondo in ('original', 'white', 'transparent')),
  giro integer not null check (giro between 0 and 3),
  centrado boolean not null default false,
  margen integer not null default 8 check (margen between 0 and 40),
  ancho integer not null check (ancho > 0),
  alto integer not null check (alto > 0),
  hash_mascara text,
  ruta_mascara text unique,
  foto_id uuid references public.fotografias(id),
  creado_en timestamptz not null default now(),
  unique (activo_id, numero)
);

create table public.forma_trabajos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  activo_id uuid not null references public.forma_activos(id) on delete cascade,
  hash text not null,
  ruta_resultado text,
  estado text not null check (estado in ('pendiente', 'procesando', 'listo', 'error', 'cancelado')),
  error text,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create index forma_trabajos_activo_idx on public.forma_trabajos (tenant_id, activo_id, creado_en desc);
create index forma_revisiones_foto_idx on public.forma_revisiones (foto_id);

create table public.forma_comprobantes (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  clave uuid not null,
  revision_id uuid not null references public.forma_revisiones(id),
  foto_id uuid,
  creado_en timestamptz not null default now(),
  primary key (tenant_id, clave)
);

alter table public.forma_comprobantes enable row level security;

create policy forma_comprobantes_propios on public.forma_comprobantes
  for select to authenticated
  using (tenant_id = public.current_tenant());

revoke all on public.forma_comprobantes from public, anon, authenticated;
grant select on public.forma_comprobantes to authenticated;

alter table public.forma_activos enable row level security;
alter table public.forma_revisiones enable row level security;
alter table public.forma_trabajos enable row level security;

create policy forma_activos_propios on public.forma_activos
  for all to authenticated
  using (tenant_id = public.current_tenant())
  with check (tenant_id = public.current_tenant() and autor_id = auth.uid());

create policy forma_revisiones_propias on public.forma_revisiones
  for all to authenticated
  using (tenant_id = public.current_tenant())
  with check (tenant_id = public.current_tenant());

create policy forma_trabajos_propios on public.forma_trabajos
  for all to authenticated
  using (tenant_id = public.current_tenant())
  with check (tenant_id = public.current_tenant());

revoke all on public.forma_activos from public, anon;
revoke all on public.forma_revisiones from public, anon;
revoke all on public.forma_trabajos from public, anon;
grant select, insert, update, delete on public.forma_activos to authenticated;
grant select, insert, update, delete on public.forma_revisiones to authenticated;
grant select, insert, update, delete on public.forma_trabajos to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'forma-privado',
  'forma-privado',
  false,
  12582912,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = 12582912,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists forma_privado_leer on storage.objects;
drop policy if exists forma_privado_cargar on storage.objects;
drop policy if exists forma_privado_borrar on storage.objects;

create policy forma_privado_leer on storage.objects
  for select to authenticated
  using (
    bucket_id = 'forma-privado'
    and (storage.foldername(name))[1] = public.current_tenant()::text
  );

create policy forma_privado_cargar on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'forma-privado'
    and (storage.foldername(name))[1] = public.current_tenant()::text
  );

create policy forma_privado_borrar on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'forma-privado'
    and (storage.foldername(name))[1] = public.current_tenant()::text
  );

create or replace function public.forma_vincular_foto(
  p_ruta text,
  p_revision uuid,
  p_publicar boolean,
  p_clave uuid
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_foto uuid;
  v_activo uuid;
begin
  if public.current_rol() is distinct from 'dueno' then
    raise exception 'Solo el propietario confirma la fotografía' using errcode = '42501';
  end if;

  select activo_id into v_activo
  from public.forma_revisiones
  where id = p_revision
    and tenant_id = public.current_tenant()
    and foto_id is null;

  if v_activo is null then
    raise exception 'La revisión no está disponible para este comercio' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.forma_activos
    where id = v_activo
      and tenant_id = public.current_tenant()
      and autor_id = auth.uid()
  ) then
    raise exception 'La fotografía original no pertenece a este comercio' using errcode = '42501';
  end if;

  update public.fotografias
     set publicar = p_publicar
   where tenant_id = public.current_tenant()
     and ruta = p_ruta
  returning id into v_foto;

  if v_foto is null then
    raise exception 'La fotografía confirmada no pertenece a este comercio' using errcode = '42501';
  end if;

  update public.forma_revisiones
     set foto_id = v_foto
   where id = p_revision
     and tenant_id = public.current_tenant()
     and foto_id is null;

  if not found then
    raise exception 'La revisión no está disponible para este comercio' using errcode = '42501';
  end if;

  insert into public.forma_comprobantes (tenant_id, clave, revision_id, foto_id)
  values (public.current_tenant(), p_clave, p_revision, v_foto);

  return v_foto;
end $$;

revoke all on function public.forma_vincular_foto(text, uuid, boolean, uuid) from public, anon;
grant execute on function public.forma_vincular_foto(text, uuid, boolean, uuid) to authenticated;

create or replace function public.vidriera_catalogo(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v public.vidrieras%rowtype;
  productos jsonb;
begin
  select * into v
  from public.vidrieras
  where slug = lower(btrim(coalesce(p_slug, '')));

  if not found or not public.vidriera_puede_ver(v.activa, v.tenant_id) then
    return null;
  end if;

  select coalesce(
    jsonb_agg(item order by (item->>'destacado') = 'true' desc, (item->>'orden')::int, item->>'nombre'),
    '[]'::jsonb
  )
    into productos
  from (
    select jsonb_strip_nulls(jsonb_build_object(
      'id', m.id,
      'nombre', m.nombre,
      'categoria', m.categoria,
      'descripcion', nullif(btrim(coalesce(m.descripcion, '')), ''),
      'destacado', m.destacado,
      'orden', m.orden_vidriera,
      'reposicion', m.reposicion_prevista,
      'estado', case
        when coalesce(d.disponibles, 0) = 0 then 'agotado'
        when d.disponibles = 1 then 'ultima'
        else 'disponible'
      end,
      'precio', case when v.mostrar_precio then coalesce(
        (
          select min(p.precio_venta)
          from public.piezas p
          where p.modelo_id = m.id
            and p.estado in ('en_stock', 'en_oferta')
        ),
        (select min(p.precio_venta) from public.piezas p where p.modelo_id = m.id)
      ) end,
      'variantes', coalesce((
        select jsonb_agg(
          jsonb_strip_nulls(jsonb_build_object(
            'talle', nullif(s.talle, ''),
            'color', nullif(s.color, ''),
            'estado', case
              when s.disponibles = 0 then 'agotado'
              when s.disponibles = 1 then 'ultima'
              else 'disponible'
            end,
            'cantidad', case when v.mostrar_cantidad then s.disponibles else null end
          ))
          order by s.talle, s.color
        )
        from (
          select talle, color, sum(disponibles)::int as disponibles
          from (
            select coalesce(va.talle, p.talle, '') as talle,
                   coalesce(va.color, p.color, '') as color,
                   case when p.estado in ('en_stock', 'en_oferta') then 1 else 0 end as disponibles
            from public.piezas p
            left join public.variantes va on va.id = p.variante_id
            where p.modelo_id = m.id
            union all
            select va.talle, va.color, 0
            from public.variantes va
            where va.modelo_id = m.id
          ) crudo
          group by talle, color
        ) s
      ), '[]'::jsonb),
      'fotos', coalesce((
        select jsonb_agg(f.id order by f.principal desc, f.created_at)
        from public.fotografias f
        where f.modelo_id = m.id
          and f.publicar
      ), '[]'::jsonb)
    )) as item
    from public.modelos m
    left join (
      select modelo_id, count(*) filter (where estado in ('en_stock', 'en_oferta'))::int as disponibles
      from public.piezas
      where tenant_id = v.tenant_id
      group by modelo_id
    ) d on d.modelo_id = m.id
    where m.tenant_id = v.tenant_id
      and m.oculto = false
      and m.estado_publicacion = 'listo'
    and (not v.ocultar_sin_foto or exists (
      select 1 from public.fotografias fx
      where fx.modelo_id = m.id and fx.publicar
    ))
      and (v.sin_stock = 'mostrar' or coalesce(d.disponibles, 0) > 0)
  ) filas;

  return jsonb_build_object(
    'activa', v.activa,
    'nombre', v.nombre_comercial,
    'descripcion', v.descripcion,
    'contacto', v.contacto,
    'whatsapp', v.whatsapp,
    'horarios', v.horarios,
    'mostrarPrecio', v.mostrar_precio,
    'logo', v.logo_ruta is not null,
    'productos', productos
  );
end $$;

create or replace function public.vidriera_archivo(p_slug text, p_foto uuid, p_mini boolean default false)
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v public.vidrieras%rowtype;
  ruta text;
begin
  if p_foto is null then
    return null;
  end if;

  select * into v
  from public.vidrieras
  where slug = lower(btrim(coalesce(p_slug, '')));

  if not found or not public.vidriera_puede_ver(v.activa, v.tenant_id) then
    return null;
  end if;

  select case when p_mini then f.ruta_mini else f.ruta end
    into ruta
  from public.fotografias f
  join public.modelos m on m.id = f.modelo_id
  where f.id = p_foto
    and f.publicar
    and f.tenant_id = v.tenant_id
    and m.tenant_id = v.tenant_id
    and m.oculto = false
    and m.estado_publicacion = 'listo'
    and (not v.ocultar_sin_foto or exists (
      select 1 from public.fotografias fx
      where fx.modelo_id = m.id and fx.publicar
    ))
    and (
      v.sin_stock = 'mostrar'
      or exists (
        select 1
        from public.piezas p
        where p.modelo_id = m.id
          and p.estado in ('en_stock', 'en_oferta')
      )
    );

  if ruta is null or ruta !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/(ficha|mini)\.webp$' then
    return null;
  end if;
  if split_part(ruta, '/', 1) is distinct from v.tenant_id::text then
    return null;
  end if;
  return ruta;
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('0014', 'forma_experimental')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
