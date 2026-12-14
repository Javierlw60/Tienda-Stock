-- Vidriera digital. No modifica las migraciones anteriores ni el laboratorio visual.
-- La visita anónima no lee las tablas del inventario: solo estas funciones,
-- y cada una devuelve la proyección pública de una tienda.

alter table public.modelos
  add column orden_vidriera integer not null default 0;

alter table public.modelos
  add constraint modelos_orden_vidriera_ok check (orden_vidriera between 0 and 100000);

create or replace function public.proteger_modelo()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;
  if new.tenant_id is distinct from old.tenant_id then
    raise exception 'El modelo no cambia de tienda';
  end if;
  if public.current_rol() is distinct from 'dueno'
     and (
       new.oculto is distinct from old.oculto
       or new.destacado is distinct from old.destacado
       or new.estado_publicacion is distinct from old.estado_publicacion
       or new.reposicion_prevista is distinct from old.reposicion_prevista
       or new.orden_vidriera is distinct from old.orden_vidriera
     ) then
    raise exception 'La vidriera la prepara el dueño';
  end if;
  return new;
end $$;

create table public.vidrieras (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  activa boolean not null default false,
  nombre_comercial text not null,
  slug text not null,
  descripcion text not null default '',
  contacto text not null default '',
  whatsapp text not null default '',
  horarios text not null default '',
  mostrar_precio boolean not null default true,
  mostrar_cantidad boolean not null default false,
  sin_stock text not null default 'mostrar',
  logo_ruta text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vidrieras_nombre_ok check (char_length(btrim(nombre_comercial)) between 1 and 80),
  constraint vidrieras_slug_ok check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' and char_length(slug) between 3 and 40),
  constraint vidrieras_descripcion_ok check (char_length(descripcion) <= 500),
  constraint vidrieras_contacto_ok check (char_length(contacto) <= 160),
  constraint vidrieras_horarios_ok check (char_length(horarios) <= 200),
  constraint vidrieras_whatsapp_ok check (whatsapp = '' or whatsapp ~ '^[0-9]{8,15}$'),
  constraint vidrieras_sin_stock_ok check (sin_stock in ('mostrar', 'ocultar')),
  constraint vidrieras_logo_ok check (
    logo_ruta is null or logo_ruta = tenant_id::text || '/vidriera/logo.webp'
  )
);

create unique index vidrieras_slug on public.vidrieras (slug);

alter table public.vidrieras enable row level security;
alter table public.vidrieras force row level security;

create policy vidrieras_select on public.vidrieras
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy vidrieras_insert on public.vidrieras
  for insert to authenticated
  with check (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

create policy vidrieras_update on public.vidrieras
  for update to authenticated
  using (tenant_id = public.current_tenant() and public.current_rol() = 'dueno')
  with check (tenant_id = public.current_tenant() and public.current_rol() = 'dueno');

revoke all on public.vidrieras from public, anon;
grant select, insert, update on public.vidrieras to authenticated;

-- Una vidriera inactiva solo la ve el dueño de esa tienda, para la vista previa.
create or replace function public.vidriera_puede_ver(p_activa boolean, p_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select p_activa or public.current_tenant() is not distinct from p_tenant
$$;

revoke all on function public.vidriera_puede_ver(boolean, uuid) from public, anon, authenticated;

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
      and m.estado_publicacion <> 'oculto'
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
    and f.tenant_id = v.tenant_id
    and m.tenant_id = v.tenant_id
    and m.oculto = false
    and m.estado_publicacion <> 'oculto'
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

create or replace function public.vidriera_logo(p_slug text)
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v public.vidrieras%rowtype;
begin
  select * into v
  from public.vidrieras
  where slug = lower(btrim(coalesce(p_slug, '')));

  if not found or v.logo_ruta is null or not public.vidriera_puede_ver(v.activa, v.tenant_id) then
    return null;
  end if;
  if v.logo_ruta is distinct from v.tenant_id::text || '/vidriera/logo.webp' then
    return null;
  end if;
  return v.logo_ruta;
end $$;

revoke all on function public.vidriera_catalogo(text) from public;
revoke all on function public.vidriera_archivo(text, uuid, boolean) from public;
revoke all on function public.vidriera_logo(text) from public;

grant execute on function public.vidriera_catalogo(text) to anon, authenticated;
grant execute on function public.vidriera_archivo(text, uuid, boolean) to anon, authenticated;
grant execute on function public.vidriera_logo(text) to anon, authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('0010', 'vidriera')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
