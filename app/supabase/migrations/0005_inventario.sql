-- Inventario: modelo comercial, variante, unidad, fotos y movimientos.
-- No modifica las migraciones anteriores. El código atómico sigue en contadores_pieza.

create type public.estado_publicacion as enum ('borrador', 'listo', 'oculto');
create type public.tipo_movimiento as enum ('ingreso', 'ajuste');

create table public.modelos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  nombre text not null,
  categoria text not null,
  marca text,
  descripcion text,
  estado_publicacion public.estado_publicacion not null default 'borrador',
  destacado boolean not null default false,
  oculto boolean not null default false,
  reposicion_prevista date,
  created_at timestamptz not null default now(),
  constraint modelos_nombre_ok check (char_length(btrim(nombre)) between 1 and 80),
  constraint modelos_categoria_ok check (char_length(btrim(categoria)) between 1 and 40)
);

create index modelos_tenant on public.modelos(tenant_id, nombre);

create table public.variantes (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  modelo_id uuid not null references public.modelos(id) on delete cascade,
  talle text not null default '',
  color text not null default '',
  created_at timestamptz not null default now(),
  unique (modelo_id, talle, color)
);

create index variantes_modelo on public.variantes(modelo_id);

alter table public.piezas
  add column modelo_id uuid references public.modelos(id),
  add column variante_id uuid references public.variantes(id);

create index piezas_modelo on public.piezas(modelo_id);
create index piezas_variante on public.piezas(variante_id);

create table public.fotografias (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  modelo_id uuid not null references public.modelos(id) on delete cascade,
  pieza_id uuid references public.piezas(id) on delete set null,
  ruta text not null,
  ruta_mini text not null,
  ancho integer,
  alto integer,
  bytes integer not null check (bytes > 0 and bytes <= 900000),
  principal boolean not null default false,
  created_at timestamptz not null default now(),
  unique (ruta),
  unique (ruta_mini)
);

create unique index fotografias_principal on public.fotografias(modelo_id) where principal;
create index fotografias_tenant on public.fotografias(tenant_id);

create table public.movimientos_stock (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  pieza_id uuid not null references public.piezas(id) on delete cascade,
  usuario_id uuid references public.users(id),
  tipo public.tipo_movimiento not null,
  cantidad integer not null check (cantidad <> 0),
  motivo text,
  clave text,
  created_at timestamptz not null default now()
);

create unique index movimientos_clave on public.movimientos_stock(tenant_id, clave) where clave is not null;
create index movimientos_pieza on public.movimientos_stock(pieza_id, created_at desc);

create table public.ingresos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  clave uuid not null,
  modelo_id uuid not null references public.modelos(id) on delete cascade,
  variante_id uuid not null references public.variantes(id) on delete cascade,
  codigos integer[] not null,
  piezas uuid[] not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, clave)
);

-- Las prendas ya cargadas pasan a ser su propio modelo. No se fusionan por nombre.
do $$
declare
  fila record;
  modelo uuid;
  variante uuid;
begin
  for fila in
    select id, tenant_id, nombre_generico, categoria, talle, color
    from public.piezas
    where modelo_id is null
  loop
    insert into public.modelos (tenant_id, nombre, categoria)
    values (fila.tenant_id, fila.nombre_generico, fila.categoria)
    returning id into modelo;

    insert into public.variantes (tenant_id, modelo_id, talle, color)
    values (fila.tenant_id, modelo, coalesce(fila.talle, ''), coalesce(fila.color, ''))
    returning id into variante;

    update public.piezas
       set modelo_id = modelo,
           variante_id = variante,
           grupo_modelo_id = modelo
     where id = fila.id;
  end loop;
end $$;

create or replace function public.vincular_modelo_pieza()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  modelo uuid;
  variante uuid;
begin
  if new.modelo_id is not null then
    return new;
  end if;

  insert into public.modelos (tenant_id, nombre, categoria)
  values (new.tenant_id, new.nombre_generico, new.categoria)
  returning id into modelo;

  insert into public.variantes (tenant_id, modelo_id, talle, color)
  values (new.tenant_id, modelo, coalesce(new.talle, ''), coalesce(new.color, ''))
  returning id into variante;

  update public.piezas
     set modelo_id = modelo,
         variante_id = variante,
         grupo_modelo_id = modelo
   where id = new.id;
  return new;
end $$;

create trigger trg_vincular_modelo_pieza
after insert on public.piezas
for each row execute function public.vincular_modelo_pieza();

create or replace function public.proteger_pieza()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;

  if new.id is distinct from old.id
     or new.tenant_id is distinct from old.tenant_id
     or new.codigo is distinct from old.codigo
     or new.fecha_ingreso is distinct from old.fecha_ingreso
     or (new.modelo_id is distinct from old.modelo_id and old.modelo_id is not null) then
    raise exception 'Ese dato de la prenda no se puede cambiar';
  end if;

  if new.estado is distinct from old.estado
     or new.fecha_salida is distinct from old.fecha_salida then
    if current_setting('app.ajuste_interno', true) is distinct from 'si' then
      raise exception 'El estado se cambia con un ajuste registrado';
    end if;
  end if;

  if new.precio_compra is distinct from old.precio_compra
     or new.coeficiente_particular is distinct from old.coeficiente_particular
     or new.llave_activa is distinct from old.llave_activa
     or new.precio_oferta is distinct from old.precio_oferta then
    if public.current_rol() is distinct from 'dueno' then
      raise exception 'El costo y el coeficiente los cambia el dueño';
    end if;
  end if;

  if new.variante_id is distinct from old.variante_id and new.variante_id is not null then
    if not exists (
      select 1 from public.variantes
      where id = new.variante_id
        and tenant_id = new.tenant_id
        and modelo_id = new.modelo_id
    ) then
      raise exception 'La variante no pertenece al modelo';
    end if;
  end if;

  return new;
end $$;

create trigger trg_proteger_pieza
before update on public.piezas
for each row execute function public.proteger_pieza();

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
     ) then
    raise exception 'La vidriera la prepara el dueño';
  end if;
  return new;
end $$;

create trigger trg_proteger_modelo
before update on public.modelos
for each row execute function public.proteger_modelo();

-- Conserva el cierre C3 y deja pasar el cambio de estado que ya hacía la venta.
create or replace function public.marcar_pieza_vendida()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform set_config('app.ajuste_interno', 'si', true);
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
  perform set_config('app.ajuste_interno', 'si', true);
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

create or replace function public.ingresar_mercaderia(
  p_clave uuid,
  p_modelo_id uuid,
  p_nombre text,
  p_categoria text,
  p_marca text,
  p_descripcion text,
  p_talle text,
  p_color text,
  p_cantidad integer,
  p_precio_compra numeric,
  p_notas text,
  p_ruta text,
  p_ruta_mini text,
  p_ancho integer,
  p_alto integer,
  p_bytes integer
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant uuid := public.current_tenant();
  v_usuario uuid := auth.uid();
  v_modelo uuid;
  v_variante uuid;
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_categoria text := btrim(coalesce(p_categoria, ''));
  v_talle text := btrim(coalesce(p_talle, ''));
  v_color text := btrim(coalesce(p_color, ''));
  v_marca text := nullif(btrim(coalesce(p_marca, '')), '');
  v_descripcion text := nullif(btrim(coalesce(p_descripcion, '')), '');
  v_codigos integer[] := '{}';
  v_piezas uuid[] := '{}';
  v_pieza uuid;
  v_codigo integer;
  v_principal boolean;
  i integer;
begin
  if v_tenant is null or v_usuario is null then
    raise exception 'Sesión inválida';
  end if;
  if p_clave is null then
    raise exception 'Falta la clave del ingreso';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_tenant::text), hashtext(p_clave::text));

  select modelo_id, variante_id, codigos, piezas
    into v_modelo, v_variante, v_codigos, v_piezas
  from public.ingresos
  where tenant_id = v_tenant and clave = p_clave;
  if found then
    return jsonb_build_object(
      'codigos', v_codigos,
      'modeloId', v_modelo,
      'varianteId', v_variante,
      'piezaIds', v_piezas,
      'repetido', true
    );
  end if;

  if p_cantidad is null or p_cantidad < 1 or p_cantidad > 30 then
    raise exception 'La cantidad debe estar entre 1 y 30';
  end if;
  if p_precio_compra is null or p_precio_compra < 0 or p_precio_compra > 100000000 then
    raise exception 'El costo no es válido';
  end if;
  if char_length(v_talle) > 24 or char_length(v_color) > 40 then
    raise exception 'Talle o color demasiado largo';
  end if;
  if (p_ruta is null) <> (p_ruta_mini is null) then
    raise exception 'La foto está incompleta';
  end if;

  if p_modelo_id is not null then
    select id, nombre, categoria into v_modelo, v_nombre, v_categoria
    from public.modelos
    where id = p_modelo_id and tenant_id = v_tenant;
    if v_modelo is null then
      raise exception 'El modelo no es de esta tienda';
    end if;
  else
    if char_length(v_nombre) < 1 or char_length(v_nombre) > 80
       or char_length(v_categoria) < 1 or char_length(v_categoria) > 40 then
      raise exception 'Nombre o categoría no válidos';
    end if;
    insert into public.modelos (tenant_id, nombre, categoria, marca, descripcion)
    values (v_tenant, v_nombre, v_categoria, v_marca, v_descripcion)
    returning id into v_modelo;
  end if;

  insert into public.variantes (tenant_id, modelo_id, talle, color)
  values (v_tenant, v_modelo, v_talle, v_color)
  on conflict (modelo_id, talle, color)
  do update set talle = excluded.talle
  returning id into v_variante;

  for i in 1..p_cantidad loop
    insert into public.piezas (
      tenant_id, categoria, nombre_generico, talle, color,
      precio_compra, precio_venta, modelo_id, variante_id, grupo_modelo_id,
      notas, foto_url, cantidad
    ) values (
      v_tenant, v_categoria, v_nombre, nullif(v_talle, ''), nullif(v_color, ''),
      p_precio_compra, 0, v_modelo, v_variante, v_modelo,
      nullif(btrim(coalesce(p_notas, '')), ''), p_ruta_mini, 1
    )
    returning id, codigo into v_pieza, v_codigo;

    v_codigos := v_codigos || v_codigo;
    v_piezas := v_piezas || v_pieza;

    insert into public.movimientos_stock (tenant_id, pieza_id, usuario_id, tipo, cantidad, motivo, clave)
    values (
      v_tenant, v_pieza, v_usuario, 'ingreso', 1, 'Ingreso de mercadería',
      p_clave::text || ':' || v_pieza::text
    );
  end loop;

  if p_ruta is not null then
    if position(v_tenant::text || '/' in p_ruta) <> 1
       or position(v_tenant::text || '/' in p_ruta_mini) <> 1
       or p_bytes is null or p_bytes < 1 or p_bytes > 900000 then
      raise exception 'La foto no pertenece a esta tienda';
    end if;
    select not exists (
      select 1 from public.fotografias where modelo_id = v_modelo and principal
    ) into v_principal;
    insert into public.fotografias (
      tenant_id, modelo_id, pieza_id, ruta, ruta_mini, ancho, alto, bytes, principal
    ) values (
      v_tenant, v_modelo, v_piezas[1], p_ruta, p_ruta_mini, p_ancho, p_alto, p_bytes, v_principal
    );
  end if;

  insert into public.ingresos (tenant_id, clave, modelo_id, variante_id, codigos, piezas)
  values (v_tenant, p_clave, v_modelo, v_variante, v_codigos, v_piezas);

  return jsonb_build_object(
    'codigos', to_jsonb(v_codigos),
    'modeloId', v_modelo,
    'varianteId', v_variante,
    'piezaIds', to_jsonb(v_piezas),
    'repetido', false
  );
end $$;

create or replace function public.ajustar_stock(
  p_pieza uuid,
  p_estado public.estado_pieza,
  p_motivo text,
  p_clave uuid
) returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant uuid := public.current_tenant();
  v_actual public.estado_pieza;
  v_motivo text := btrim(coalesce(p_motivo, ''));
begin
  if v_tenant is null or auth.uid() is null then
    raise exception 'Sesión inválida';
  end if;
  if p_clave is null then
    raise exception 'Falta la clave del ajuste';
  end if;
  if p_estado is null or p_estado not in ('en_stock', 'merma') then
    raise exception 'Ese estado no se ajusta desde el inventario';
  end if;
  if char_length(v_motivo) < 3 or char_length(v_motivo) > 180 then
    raise exception 'El ajuste necesita un motivo';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_tenant::text), hashtext(p_clave::text));
  if exists (
    select 1 from public.movimientos_stock
    where tenant_id = v_tenant and clave = p_clave::text
  ) then
    return;
  end if;

  select estado into v_actual
  from public.piezas
  where id = p_pieza and tenant_id = v_tenant
  for update;
  if not found then
    raise exception 'La prenda no es de esta tienda';
  end if;
  if v_actual not in ('en_stock', 'merma') then
    raise exception 'Esta prenda no admite un ajuste de stock';
  end if;
  if v_actual = p_estado then
    raise exception 'La prenda ya está en ese estado';
  end if;

  perform set_config('app.ajuste_interno', 'si', true);
  update public.piezas set estado = p_estado where id = p_pieza;

  insert into public.movimientos_stock (tenant_id, pieza_id, usuario_id, tipo, cantidad, motivo, clave)
  values (
    v_tenant,
    p_pieza,
    auth.uid(),
    'ajuste',
    case when p_estado = 'merma' then -1 else 1 end,
    v_motivo,
    p_clave::text
  );
end $$;

create or replace function public.editar_prenda(
  p_pieza uuid,
  p_nombre text,
  p_categoria text,
  p_marca text,
  p_descripcion text,
  p_talle text,
  p_color text,
  p_notas text,
  p_precio_compra numeric,
  p_llave boolean,
  p_coeficiente numeric,
  p_oculto boolean,
  p_destacado boolean,
  p_reposicion date,
  p_publicacion public.estado_publicacion
) returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant uuid := public.current_tenant();
  v_modelo uuid;
  v_variante uuid;
  v_nombre text := btrim(coalesce(p_nombre, ''));
  v_categoria text := btrim(coalesce(p_categoria, ''));
  v_talle text := btrim(coalesce(p_talle, ''));
  v_color text := btrim(coalesce(p_color, ''));
  v_dueno boolean := public.current_rol() = 'dueno';
begin
  if v_tenant is null or auth.uid() is null then
    raise exception 'Sesión inválida';
  end if;
  if char_length(v_nombre) < 1 or char_length(v_nombre) > 80
     or char_length(v_categoria) < 1 or char_length(v_categoria) > 40
     or char_length(v_talle) > 24 or char_length(v_color) > 40 then
    raise exception 'Los datos comerciales no son válidos';
  end if;

  select modelo_id into v_modelo
  from public.piezas
  where id = p_pieza and tenant_id = v_tenant;
  if v_modelo is null then
    raise exception 'La prenda no es de esta tienda';
  end if;

  update public.modelos
     set nombre = v_nombre,
         categoria = v_categoria,
         marca = nullif(btrim(coalesce(p_marca, '')), ''),
         descripcion = nullif(btrim(coalesce(p_descripcion, '')), '')
   where id = v_modelo and tenant_id = v_tenant;

  if v_dueno then
    update public.modelos
       set oculto = coalesce(p_oculto, oculto),
           destacado = coalesce(p_destacado, destacado),
           reposicion_prevista = p_reposicion,
           estado_publicacion = coalesce(p_publicacion, estado_publicacion)
     where id = v_modelo and tenant_id = v_tenant;
  end if;

  insert into public.variantes (tenant_id, modelo_id, talle, color)
  values (v_tenant, v_modelo, v_talle, v_color)
  on conflict (modelo_id, talle, color)
  do update set talle = excluded.talle
  returning id into v_variante;

  update public.piezas
     set nombre_generico = v_nombre,
         categoria = v_categoria
   where modelo_id = v_modelo and tenant_id = v_tenant;

  update public.piezas
     set variante_id = v_variante,
         talle = nullif(v_talle, ''),
         color = nullif(v_color, ''),
         notas = nullif(btrim(coalesce(p_notas, '')), '')
   where id = p_pieza and tenant_id = v_tenant;

  if v_dueno and p_precio_compra is not null then
    if p_precio_compra < 0 or p_precio_compra > 100000000 then
      raise exception 'El costo no es válido';
    end if;
    if p_llave and (p_coeficiente is null or p_coeficiente < 0 or p_coeficiente > 1000) then
      raise exception 'El coeficiente particular no es válido';
    end if;
    update public.piezas
       set precio_compra = p_precio_compra,
           llave_activa = coalesce(p_llave, false),
           coeficiente_particular = case when p_llave then p_coeficiente else null end
     where id = p_pieza and tenant_id = v_tenant;
  end if;
end $$;

create or replace function public.precio_previsto(p_costo numeric)
returns numeric
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  coef numeric;
begin
  if public.current_tenant() is null then
    raise exception 'Sesión inválida';
  end if;
  if p_costo is null or p_costo < 0 or p_costo > 100000000 then
    raise exception 'El costo no es válido';
  end if;
  select coeficiente_global into coef
  from public.tenant_config
  where tenant_id = public.current_tenant();
  return round(p_costo * (1 + coalesce(coef, 100) / 100), 2);
end $$;

create or replace function public.coeficiente_visible()
returns numeric
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select case
    when public.current_rol() = 'dueno' then (
      select coeficiente_global from public.tenant_config where tenant_id = public.current_tenant()
    )
    else null
  end
$$;

create or replace function public.umbral_rotacion()
returns integer
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce(
    (select dias_alerta_stock_lento from public.tenant_config where tenant_id = public.current_tenant()),
    15
  )
$$;

create or replace function public.datos_dueno(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select case
    when public.current_rol() = 'dueno' then (
      select jsonb_build_object(
        'costo', precio_compra,
        'llave', llave_activa,
        'coeficiente', coeficiente_particular
      )
      from public.piezas
      where id = p_id and tenant_id = public.current_tenant()
    )
    else null
  end
$$;

revoke insert on public.piezas from authenticated;
revoke select (precio_compra, coeficiente_particular, llave_activa) on public.piezas from authenticated;

alter table public.modelos enable row level security;
alter table public.modelos force row level security;
alter table public.variantes enable row level security;
alter table public.variantes force row level security;
alter table public.fotografias enable row level security;
alter table public.fotografias force row level security;
alter table public.movimientos_stock enable row level security;
alter table public.movimientos_stock force row level security;
alter table public.ingresos enable row level security;
alter table public.ingresos force row level security;

create policy modelos_select on public.modelos
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy modelos_update on public.modelos
  for update to authenticated
  using (tenant_id = public.current_tenant())
  with check (tenant_id = public.current_tenant());

create policy variantes_select on public.variantes
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy fotografias_select on public.fotografias
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy movimientos_select on public.movimientos_stock
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy ingresos_select on public.ingresos
  for select to authenticated
  using (tenant_id = public.current_tenant());

grant select, update on public.modelos to authenticated;
grant select on public.variantes to authenticated;
grant select on public.fotografias to authenticated;
grant select on public.movimientos_stock to authenticated;
grant select on public.ingresos to authenticated;

revoke all on function public.ingresar_mercaderia(uuid, uuid, text, text, text, text, text, text, integer, numeric, text, text, text, integer, integer, integer) from public, anon;
revoke all on function public.ajustar_stock(uuid, public.estado_pieza, text, uuid) from public, anon;
revoke all on function public.editar_prenda(uuid, text, text, text, text, text, text, text, numeric, boolean, numeric, boolean, boolean, date, public.estado_publicacion) from public, anon;
revoke all on function public.precio_previsto(numeric) from public, anon;
revoke all on function public.coeficiente_visible() from public, anon;
revoke all on function public.umbral_rotacion() from public, anon;
revoke all on function public.datos_dueno(uuid) from public, anon;
revoke all on function public.vincular_modelo_pieza() from public, anon, authenticated;
revoke all on function public.proteger_pieza() from public, anon, authenticated;
revoke all on function public.proteger_modelo() from public, anon, authenticated;

grant execute on function public.ingresar_mercaderia(uuid, uuid, text, text, text, text, text, text, integer, numeric, text, text, text, integer, integer, integer) to authenticated;
grant execute on function public.ajustar_stock(uuid, public.estado_pieza, text, uuid) to authenticated;
grant execute on function public.editar_prenda(uuid, text, text, text, text, text, text, text, numeric, boolean, numeric, boolean, boolean, date, public.estado_publicacion) to authenticated;
grant execute on function public.precio_previsto(numeric) to authenticated;
grant execute on function public.coeficiente_visible() to authenticated;
grant execute on function public.umbral_rotacion() to authenticated;
grant execute on function public.datos_dueno(uuid) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('prendas', 'prendas', false, 1048576, array['image/webp'])
on conflict (id) do update
set public = false,
    file_size_limit = 1048576,
    allowed_mime_types = array['image/webp'];

drop policy if exists prendas_leer on storage.objects;
drop policy if exists prendas_cargar on storage.objects;
drop policy if exists prendas_borrar on storage.objects;

create policy prendas_leer on storage.objects
  for select to authenticated
  using (
    bucket_id = 'prendas'
    and (storage.foldername(name))[1] = public.current_tenant()::text
  );

create policy prendas_cargar on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'prendas'
    and (storage.foldername(name))[1] = public.current_tenant()::text
  );

create policy prendas_borrar on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'prendas'
    and (storage.foldername(name))[1] = public.current_tenant()::text
  );

notify pgrst, 'reload schema';
