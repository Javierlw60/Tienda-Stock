-- Publicacion explicita y opcion de ocultar productos sin foto.
-- Los modelos que ya estaban visibles quedan en listo.

alter table public.vidrieras
  add column ocultar_sin_foto boolean not null default false;

alter table public.modelos disable trigger trg_proteger_modelo;
update public.modelos
   set estado_publicacion = 'listo'
 where oculto = false
   and estado_publicacion = 'borrador';
alter table public.modelos enable trigger trg_proteger_modelo;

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
      and m.estado_publicacion = 'listo'
    and (not v.ocultar_sin_foto or exists (
      select 1 from public.fotografias fx where fx.modelo_id = m.id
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
    and f.tenant_id = v.tenant_id
    and m.tenant_id = v.tenant_id
    and m.oculto = false
    and m.estado_publicacion = 'listo'
    and (not v.ocultar_sin_foto or exists (
      select 1 from public.fotografias fx where fx.modelo_id = m.id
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
values ('0011', 'vidriera_publicacion')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
