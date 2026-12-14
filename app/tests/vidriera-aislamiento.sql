-- Aislamiento de la vidriera. Se revierte al terminar y no toca el laboratorio visual.
begin;

insert into public.tenants (id, nombre_local)
values
  ('00000000-0000-4000-8000-0000000000a1', 'Alfa prueba'),
  ('00000000-0000-4000-8000-0000000000b1', 'Beta prueba');

insert into public.tenant_config (tenant_id, coeficiente_global)
values
  ('00000000-0000-4000-8000-0000000000a1', 100),
  ('00000000-0000-4000-8000-0000000000b1', 100);

insert into public.vidrieras (tenant_id, activa, nombre_comercial, slug, whatsapp, mostrar_precio, mostrar_cantidad, sin_stock)
values
  ('00000000-0000-4000-8000-0000000000a1', true, 'Alfa', 'alfa-prueba-vidriera', '5491100000001', true, false, 'mostrar'),
  ('00000000-0000-4000-8000-0000000000b1', true, 'Beta', 'beta-prueba-vidriera', '5491100000002', false, true, 'mostrar');

insert into public.modelos (id, tenant_id, nombre, categoria, descripcion, estado_publicacion, oculto, destacado, orden_vidriera, reposicion_prevista)
values
  ('00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000a1', 'Remera visible', 'Remera', 'Lista para la vidriera', 'listo', false, true, 0, null),
  ('00000000-0000-4000-8000-0000000000a3', '00000000-0000-4000-8000-0000000000a1', 'Campera oculta', 'Campera', 'No debe salir', 'oculto', true, false, 1, null),
  ('00000000-0000-4000-8000-0000000000a4', '00000000-0000-4000-8000-0000000000a1', 'Buzo agotado', 'Buzo', null, 'listo', false, false, 2, '2026-12-20'),
  ('00000000-0000-4000-8000-0000000000ab', '00000000-0000-4000-8000-0000000000a1', 'Sin autorizar', 'Remera', null, 'borrador', false, false, 3, null),
  ('00000000-0000-4000-8000-0000000000b2', '00000000-0000-4000-8000-0000000000b1', 'Pantalon beta', 'Pantalón', null, 'listo', false, false, 0, null);

insert into public.variantes (id, tenant_id, modelo_id, talle, color)
values
  ('00000000-0000-4000-8000-0000000000a5', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a2', 'M', 'Negro'),
  ('00000000-0000-4000-8000-0000000000a6', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a2', 'S', 'Negro'),
  ('00000000-0000-4000-8000-0000000000a7', '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000a4', 'L', 'Gris');

insert into public.piezas (id, tenant_id, codigo, categoria, nombre_generico, talle, color, precio_compra, precio_venta, estado, modelo_id, variante_id)
values
  ('00000000-0000-4000-8000-0000000000a8', '00000000-0000-4000-8000-0000000000a1', 99001, 'Remera', 'Remera visible', 'M', 'Negro', 17.13, 1, 'en_stock', '00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000a5'),
  ('00000000-0000-4000-8000-0000000000a9', '00000000-0000-4000-8000-0000000000a1', 99002, 'Remera', 'Remera visible', 'S', 'Negro', 17.13, 1, 'vendido', '00000000-0000-4000-8000-0000000000a2', '00000000-0000-4000-8000-0000000000a6'),
  ('00000000-0000-4000-8000-0000000000b3', '00000000-0000-4000-8000-0000000000b1', 99001, 'Pantalón', 'Pantalon beta', '40', 'Azul', 80, 1, 'en_stock', '00000000-0000-4000-8000-0000000000b2', null);

insert into public.fotografias (id, tenant_id, modelo_id, ruta, ruta_mini, bytes, principal)
values (
  '00000000-0000-4000-8000-0000000000aa',
  '00000000-0000-4000-8000-0000000000a1',
  '00000000-0000-4000-8000-0000000000a2',
  '00000000-0000-4000-8000-0000000000a1/00000000-0000-4000-8000-0000000000aa/ficha.webp',
  '00000000-0000-4000-8000-0000000000a1/00000000-0000-4000-8000-0000000000aa/mini.webp',
  100,
  true
);

set local role anon;

do $$
declare
  alfa jsonb := public.vidriera_catalogo('alfa-prueba-vidriera');
  beta jsonb := public.vidriera_catalogo('beta-prueba-vidriera');
  producto jsonb;
  variante jsonb;
begin
  if alfa is null or beta is null then
    raise exception 'el catalogo publico no respondio';
  end if;
  if alfa->>'nombre' is distinct from 'Alfa' or beta->>'nombre' is distinct from 'Beta' then
    raise exception 'se mezclaron los comercios';
  end if;
  if alfa::text like '%Pantalon beta%' or beta::text like '%Remera visible%' then
    raise exception 'un comercio ve productos del otro';
  end if;
  if alfa::text like '%Campera oculta%' or alfa::text like '%00000000-0000-4000-8000-0000000000a3%' then
    raise exception 'el producto oculto sigue publicado';
  end if;
  if alfa::text like '%Sin autorizar%' then
    raise exception 'un borrador se publico sin decision del dueno';
  end if;
  if alfa::text like '%precio_compra%' or alfa::text like '%coeficiente%' or alfa::text like '%17.13%' or alfa::text like '%"codigo"%' then
    raise exception 'la respuesta publica incluye datos internos';
  end if;
  if alfa::text like '%00000000-0000-4000-8000-0000000000a8%' then
    raise exception 'la respuesta publica incluye la unidad fisica';
  end if;

  select item into producto
  from jsonb_array_elements(alfa->'productos') item
  where item->>'nombre' = 'Remera visible';
  if producto is null or producto->>'estado' is distinct from 'ultima' then
    raise exception 'la ultima unidad no sale del inventario';
  end if;
  if (producto->>'precio')::numeric is distinct from 34.26 then
    raise exception 'el precio publico no es el de venta: %', producto->>'precio';
  end if;

  select item into variante
  from jsonb_array_elements(producto->'variantes') item
  where item->>'talle' = 'S';
  if variante->>'estado' is distinct from 'agotado' or variante ? 'cantidad' then
    raise exception 'el talle agotado no queda bien o muestra cantidad';
  end if;

  select item into producto
  from jsonb_array_elements(alfa->'productos') item
  where item->>'nombre' = 'Buzo agotado';
  if producto->>'estado' is distinct from 'agotado' or producto->>'reposicion' is distinct from '2026-12-20' then
    raise exception 'el agotado o la reposicion no se informan';
  end if;

  select item into producto
  from jsonb_array_elements(beta->'productos') item
  where item->>'nombre' = 'Pantalon beta';
  if producto ? 'precio' then
    raise exception 'beta muestra el precio aunque lo oculto';
  end if;
  select item into variante from jsonb_array_elements(producto->'variantes') item limit 1;
  if (variante->>'cantidad')::int is distinct from 1 then
    raise exception 'beta no muestra la cantidad que pidio';
  end if;
end $$;

reset role;
update public.vidrieras set sin_stock = 'ocultar' where slug = 'alfa-prueba-vidriera';
set local role anon;

do $$
declare
  alfa jsonb := public.vidriera_catalogo('alfa-prueba-vidriera');
begin
  if alfa::text like '%Buzo agotado%' then
    raise exception 'el agotado sigue visible cuando el comercio pidio ocultarlo';
  end if;
  if public.vidriera_archivo('alfa-prueba-vidriera', '00000000-0000-4000-8000-0000000000aa', false)
     is distinct from '00000000-0000-4000-8000-0000000000a1/00000000-0000-4000-8000-0000000000aa/ficha.webp' then
    raise exception 'la foto publicada no se autoriza';
  end if;
  if public.vidriera_archivo('beta-prueba-vidriera', '00000000-0000-4000-8000-0000000000aa', false) is not null then
    raise exception 'otro comercio puede pedir la foto';
  end if;
end $$;

reset role;
update public.vidrieras
   set activa = true, sin_stock = 'mostrar', ocultar_sin_foto = true
 where slug = 'alfa-prueba-vidriera';
set local role anon;

do $$
declare
  alfa jsonb := public.vidriera_catalogo('alfa-prueba-vidriera');
begin
  if alfa::text like '%Buzo agotado%' then
    raise exception 'un producto sin foto sigue visible';
  end if;
  if alfa::text not like '%Remera visible%' then
    raise exception 'se oculto un producto que tiene foto';
  end if;
end $$;

reset role;
update public.vidrieras set activa = false, ocultar_sin_foto = false where slug = 'alfa-prueba-vidriera';
set local role anon;

do $$
declare
  n int;
begin
  if public.vidriera_catalogo('alfa-prueba-vidriera') is not null then
    raise exception 'la vidriera inactiva sigue publica';
  end if;
  if public.vidriera_archivo('alfa-prueba-vidriera', '00000000-0000-4000-8000-0000000000aa', false) is not null then
    raise exception 'la foto de una vidriera inactiva sigue publica';
  end if;
  begin
    select count(*) into n from public.modelos;
    if n > 0 then
      raise exception 'anon lee la tabla de modelos';
    end if;
  exception when insufficient_privilege then
    null;
  end;
  begin
    select count(*) into n from public.vidrieras;
    if n > 0 then
      raise exception 'anon lee la tabla de vidrieras';
    end if;
  exception when insufficient_privilege then
    null;
  end;
  begin
    select count(*) into n from public.piezas;
    if n > 0 then
      raise exception 'anon lee la tabla de piezas';
    end if;
  exception when insufficient_privilege then
    null;
  end;
end $$;

reset role;
rollback;
