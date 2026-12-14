-- Fase 3. Caja operativa y confirmación atómica de ventas.
-- Reutiliza ventas, venta_items y el marcado de la prenda vendida.
-- No crea un stock paralelo para la vidriera.

alter table public.users
  add column puede_descontar boolean not null default false;

alter table public.tenant_config
  add column zona_horaria text not null default 'America/Argentina/Buenos_Aires';

alter table public.ventas
  add column descuento numeric(12,2) not null default 0 check (descuento >= 0),
  add column pago_combinado boolean not null default false,
  add column sesion_id uuid,
  add column descuento_autorizado_por uuid references public.users(id);

create table public.cajas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  nombre text not null default 'Caja principal',
  activa boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, nombre)
);

-- Una caja activa por comercio en esta versión. Se puede retirar este índice
-- cuando un comercio necesite más de una caja; las sesiones ya son por caja.
create unique index cajas_una_activa on public.cajas (tenant_id) where activa;

create table public.sesiones_caja (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  caja_id uuid not null references public.cajas(id) on delete cascade,
  estado text not null check (estado in ('abierta', 'cerrada')),
  abierta_por uuid not null references public.users(id),
  abierta_en timestamptz not null default now(),
  efectivo_inicial numeric(12,2) not null check (efectivo_inicial >= 0),
  observaciones_apertura text check (observaciones_apertura is null or char_length(observaciones_apertura) <= 500),
  cerrada_por uuid references public.users(id),
  cerrada_en timestamptz,
  efectivo_contado numeric(12,2) check (efectivo_contado is null or efectivo_contado >= 0),
  observaciones_cierre text check (observaciones_cierre is null or char_length(observaciones_cierre) <= 500),
  efectivo_esperado numeric(12,2),
  diferencia numeric(12,2),
  check (
    (estado = 'abierta' and cerrada_en is null and efectivo_contado is null and cerrada_por is null)
    or (estado = 'cerrada' and cerrada_en is not null and efectivo_contado is not null and efectivo_esperado is not null and diferencia is not null and cerrada_por is not null)
  )
);

create unique index sesiones_una_abierta on public.sesiones_caja (caja_id) where estado = 'abierta';
create index sesiones_tenant on public.sesiones_caja (tenant_id, abierta_en desc);

alter table public.ventas
  add constraint ventas_sesion_fk foreign key (sesion_id) references public.sesiones_caja(id);

create table public.movimientos_caja (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  sesion_id uuid not null references public.sesiones_caja(id) on delete cascade,
  usuario_id uuid not null references public.users(id),
  tipo text not null check (tipo in ('ingreso', 'egreso')),
  importe numeric(12,2) not null check (importe > 0),
  motivo text not null check (char_length(btrim(motivo)) between 1 and 200),
  created_at timestamptz not null default now()
);

create index movimientos_caja_sesion on public.movimientos_caja (sesion_id, created_at);

create table public.venta_pagos (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  venta_id uuid not null references public.ventas(id) on delete cascade,
  medio public.medio_pago not null,
  importe numeric(12,2) not null check (importe > 0),
  recibido numeric(12,2),
  vuelto numeric(12,2) not null default 0 check (vuelto >= 0),
  check (
    (medio = 'efectivo' and recibido is not null and recibido >= importe and vuelto = recibido - importe)
    or (medio <> 'efectivo' and recibido is null and vuelto = 0)
  )
);

create index venta_pagos_venta on public.venta_pagos (venta_id);

create table public.contadores_venta (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  ultimo integer not null check (ultimo >= 0)
);

create table public.auditoria (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  usuario_id uuid references public.users(id),
  accion text not null,
  entidad text not null,
  entidad_id uuid,
  detalle jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index auditoria_tenant on public.auditoria (tenant_id, created_at desc);
create index ventas_sesion on public.ventas (sesion_id);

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
       or new.activo is distinct from old.activo
       or new.puede_descontar is distinct from old.puede_descontar then
      raise exception 'No se puede cambiar el rol ni los permisos';
    end if;
  elsif old.id = auth.uid() and new.rol is distinct from old.rol then
    raise exception 'No se puede cambiar el propio rol';
  end if;
  return new;
end $$;

create or replace function public.crear_caja_principal()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  insert into public.cajas (tenant_id, nombre)
  values (new.id, 'Caja principal')
  on conflict (tenant_id, nombre) do nothing;
  return new;
end $$;

create trigger trg_crear_caja_principal
after insert on public.tenants
for each row execute function public.crear_caja_principal();

insert into public.cajas (tenant_id, nombre)
select id, 'Caja principal' from public.tenants
on conflict (tenant_id, nombre) do nothing;

create or replace function public.exigir_operacion_interna()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Esa operación no se elimina';
  end if;
  if current_setting('app.venta_interna', true) is distinct from 'si' then
    raise exception 'Esa operación se registra desde la caja';
  end if;
  return new;
end $$;

create trigger trg_venta_interna
before insert or update or delete on public.ventas
for each row execute function public.exigir_operacion_interna();

create trigger trg_item_interno
before insert or update or delete on public.venta_items
for each row execute function public.exigir_operacion_interna();

create trigger trg_pago_interno
before insert or update or delete on public.venta_pagos
for each row execute function public.exigir_operacion_interna();

create trigger trg_sesion_interna
before insert or update or delete on public.sesiones_caja
for each row execute function public.exigir_operacion_interna();

create trigger trg_movimiento_interno
before insert or update or delete on public.movimientos_caja
for each row execute function public.exigir_operacion_interna();

create trigger trg_auditoria_interna
before insert or update or delete on public.auditoria
for each row execute function public.exigir_operacion_interna();

create or replace function public.venta_inmutable()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'UPDATE' and old.estado = 'confirmada' and current_setting('app.venta_interna', true) is distinct from 'si' then
    raise exception 'Una venta confirmada no se modifica';
  end if;
  return new;
end $$;

create trigger trg_venta_inmutable
before update on public.ventas
for each row execute function public.venta_inmutable();

create or replace function public.sesion_cerrada_inmutable()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if old.estado = 'cerrada' then
    raise exception 'Una caja cerrada no se modifica';
  end if;
  return new;
end $$;

create trigger trg_sesion_cerrada
before update on public.sesiones_caja
for each row execute function public.sesion_cerrada_inmutable();

create or replace function public.monto_descuento(p_base numeric, p_tipo text, p_valor numeric)
returns numeric
language plpgsql
immutable
set search_path = pg_catalog, public
as $$
declare
  v_monto numeric;
begin
  if p_base is null or p_base < 0 then
    raise exception 'El importe no puede ser negativo';
  end if;
  if p_tipo is null or p_tipo = 'ninguno' or coalesce(p_valor, 0) = 0 then
    return 0;
  end if;
  if p_valor < 0 or p_valor is distinct from round(p_valor, 2) then
    raise exception 'El descuento no es válido';
  end if;
  if p_tipo = 'porcentaje' then
    if p_valor > 100 then
      raise exception 'El porcentaje de descuento no puede superar 100';
    end if;
    v_monto := round(p_base * p_valor / 100, 2);
  elsif p_tipo = 'importe' then
    v_monto := p_valor;
  else
    raise exception 'El tipo de descuento no es válido';
  end if;
  if v_monto > p_base then
    raise exception 'El descuento supera el valor correspondiente';
  end if;
  return v_monto;
end $$;

create or replace function public.zona_comercio()
returns text
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_zona text;
begin
  if public.current_tenant() is null then
    return 'America/Argentina/Buenos_Aires';
  end if;
  select zona_horaria into v_zona
  from public.tenant_config
  where tenant_id = public.current_tenant();
  if v_zona is null then
    return 'America/Argentina/Buenos_Aires';
  end if;
  begin
    perform now() at time zone v_zona;
  exception when others then
    return 'America/Argentina/Buenos_Aires';
  end;
  return v_zona;
end $$;

create or replace function public.venta_resumen(p_id uuid, p_reusada boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant uuid := public.current_tenant();
  v_json jsonb;
begin
  if v_tenant is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select jsonb_build_object(
    'id', v.id,
    'numero', v.comprobante_numero,
    'fecha', v.fecha,
    'estado', v.estado,
    'subtotal', v.subtotal,
    'descuento', v.descuento,
    'total', v.total,
    'pagoCombinado', v.pago_combinado,
    'reusada', p_reusada,
    'vendedor', u.nombre,
    'comercio', t.nombre_local,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'piezaId', i.pieza_id,
        'codigo', p.codigo,
        'nombre', p.nombre_generico,
        'talle', p.talle,
        'color', p.color,
        'precio', i.precio_venta_momento,
        'descuento', i.descuento
      ) order by p.codigo), '[]'::jsonb)
      from public.venta_items i
      join public.piezas p on p.id = i.pieza_id
      where i.venta_id = v.id
    ),
    'pagos', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'medio', pg.medio,
        'importe', pg.importe,
        'recibido', pg.recibido,
        'vuelto', pg.vuelto
      )), '[]'::jsonb)
      from public.venta_pagos pg
      where pg.venta_id = v.id
    )
  )
  into v_json
  from public.ventas v
  join public.users u on u.id = v.vendedor_id
  join public.tenants t on t.id = v.tenant_id
  where v.id = p_id and v.tenant_id = v_tenant;

  if v_json is null then
    raise exception 'La venta no pertenece a este comercio';
  end if;
  return v_json;
end $$;

create or replace function public.abrir_caja(p_efectivo_inicial numeric, p_observaciones text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_usuario uuid := auth.uid();
  v_tenant uuid;
  v_caja uuid;
  v_sesion uuid;
  v_activo boolean;
begin
  if v_usuario is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select tenant_id, activo into v_tenant, v_activo
  from public.users where id = v_usuario;
  if v_tenant is null or v_activo is distinct from true then
    raise exception 'Tu usuario no está activo';
  end if;
  if p_efectivo_inicial is null or p_efectivo_inicial < 0 or p_efectivo_inicial is distinct from round(p_efectivo_inicial, 2) then
    raise exception 'El efectivo inicial no es válido';
  end if;
  if p_observaciones is not null and char_length(btrim(p_observaciones)) > 500 then
    raise exception 'La observación es demasiado larga';
  end if;

  select id into v_caja
  from public.cajas
  where tenant_id = v_tenant and activa
  for update;
  if v_caja is null then
    raise exception 'Este comercio no tiene una caja activa';
  end if;
  if exists (
    select 1 from public.sesiones_caja
    where caja_id = v_caja and estado = 'abierta'
  ) then
    raise exception 'La caja ya está abierta';
  end if;

  perform set_config('app.venta_interna', 'si', true);
  insert into public.sesiones_caja (tenant_id, caja_id, estado, abierta_por, efectivo_inicial, observaciones_apertura)
  values (v_tenant, v_caja, 'abierta', v_usuario, p_efectivo_inicial, nullif(btrim(p_observaciones), ''))
  returning id into v_sesion;

  insert into public.auditoria (tenant_id, usuario_id, accion, entidad, entidad_id, detalle)
  values (v_tenant, v_usuario, 'caja_abierta', 'sesiones_caja', v_sesion, jsonb_build_object('efectivoInicial', p_efectivo_inicial));

  return jsonb_build_object('sesionId', v_sesion, 'cajaId', v_caja);
end $$;

create or replace function public.efectivo_esperado(p_sesion uuid)
returns numeric
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select s.efectivo_inicial
    + coalesce((
        select sum(pg.importe)
        from public.venta_pagos pg
        join public.ventas v on v.id = pg.venta_id
        where v.sesion_id = s.id and v.estado = 'confirmada' and pg.medio = 'efectivo'
      ), 0)
    + coalesce((select sum(m.importe) from public.movimientos_caja m where m.sesion_id = s.id and m.tipo = 'ingreso'), 0)
    - coalesce((select sum(m.importe) from public.movimientos_caja m where m.sesion_id = s.id and m.tipo = 'egreso'), 0)
  from public.sesiones_caja s
  where s.id = p_sesion and s.tenant_id = public.current_tenant()
$$;

create or replace function public.resumen_caja()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant uuid := public.current_tenant();
  v_json jsonb;
begin
  if v_tenant is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select jsonb_build_object(
    'sesionId', s.id,
    'caja', c.nombre,
    'estado', s.estado,
    'abiertaEn', s.abierta_en,
    'abiertaPor', ua.nombre,
    'efectivoInicial', s.efectivo_inicial,
    'observacionesApertura', s.observaciones_apertura,
    'cerradaEn', s.cerrada_en,
    'cerradaPor', uc.nombre,
    'efectivoContado', s.efectivo_contado,
    'efectivoEsperado', case when s.estado = 'cerrada' then s.efectivo_esperado else public.efectivo_esperado(s.id) end,
    'diferencia', s.diferencia,
    'observacionesCierre', s.observaciones_cierre,
    'ventas', (select count(*) from public.ventas v where v.sesion_id = s.id and v.estado = 'confirmada'),
    'totalVendido', coalesce((select sum(v.total) from public.ventas v where v.sesion_id = s.id and v.estado = 'confirmada'), 0),
    'porMedio', coalesce((
      select jsonb_agg(jsonb_build_object('medio', medio, 'importe', importe) order by medio)
      from (
        select pg.medio::text as medio, sum(pg.importe) as importe
        from public.venta_pagos pg
        join public.ventas v on v.id = pg.venta_id
        where v.sesion_id = s.id and v.estado = 'confirmada'
        group by pg.medio
      ) medios
    ), '[]'::jsonb),
    'ingresos', coalesce((select sum(m.importe) from public.movimientos_caja m where m.sesion_id = s.id and m.tipo = 'ingreso'), 0),
    'egresos', coalesce((select sum(m.importe) from public.movimientos_caja m where m.sesion_id = s.id and m.tipo = 'egreso'), 0),
    'movimientos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'tipo', m.tipo,
        'importe', m.importe,
        'motivo', m.motivo,
        'fecha', m.created_at,
        'responsable', u.nombre
      ) order by m.created_at)
      from public.movimientos_caja m
      join public.users u on u.id = m.usuario_id
      where m.sesion_id = s.id
    ), '[]'::jsonb)
  )
  into v_json
  from public.sesiones_caja s
  join public.cajas c on c.id = s.caja_id
  join public.users ua on ua.id = s.abierta_por
  left join public.users uc on uc.id = s.cerrada_por
  where s.tenant_id = v_tenant and s.estado = 'abierta';
  return v_json;
end $$;

create or replace function public.movimiento_caja(p_tipo text, p_importe numeric, p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_usuario uuid := auth.uid();
  v_tenant uuid;
  v_sesion uuid;
  v_esperado numeric;
  v_id uuid;
begin
  if v_usuario is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select tenant_id into v_tenant from public.users where id = v_usuario and activo;
  if v_tenant is null then
    raise exception 'Tu usuario no está activo';
  end if;
  if p_tipo not in ('ingreso', 'egreso') then
    raise exception 'El movimiento de caja no es válido';
  end if;
  if p_importe is null or p_importe <= 0 or p_importe is distinct from round(p_importe, 2) then
    raise exception 'El importe no es válido';
  end if;
  if p_motivo is null or char_length(btrim(p_motivo)) = 0 or char_length(btrim(p_motivo)) > 200 then
    raise exception 'El motivo es obligatorio';
  end if;

  select id into v_sesion
  from public.sesiones_caja
  where tenant_id = v_tenant and estado = 'abierta'
  for update;
  if v_sesion is null then
    raise exception 'No hay una caja abierta';
  end if;
  v_esperado := public.efectivo_esperado(v_sesion);
  if p_tipo = 'egreso' and p_importe > v_esperado then
    raise exception 'El egreso supera el efectivo esperado';
  end if;

  perform set_config('app.venta_interna', 'si', true);
  insert into public.movimientos_caja (tenant_id, sesion_id, usuario_id, tipo, importe, motivo)
  values (v_tenant, v_sesion, v_usuario, p_tipo, p_importe, btrim(p_motivo))
  returning id into v_id;
  insert into public.auditoria (tenant_id, usuario_id, accion, entidad, entidad_id, detalle)
  values (v_tenant, v_usuario, 'movimiento_caja', 'movimientos_caja', v_id, jsonb_build_object('tipo', p_tipo, 'importe', p_importe, 'motivo', btrim(p_motivo)));
  return public.resumen_caja();
end $$;

create or replace function public.cerrar_caja(p_efectivo_contado numeric, p_observaciones text default null)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_usuario uuid := auth.uid();
  v_tenant uuid;
  v_sesion uuid;
  v_esperado numeric;
begin
  if v_usuario is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select tenant_id into v_tenant from public.users where id = v_usuario and activo;
  if v_tenant is null then
    raise exception 'Tu usuario no está activo';
  end if;
  if p_efectivo_contado is null or p_efectivo_contado < 0 or p_efectivo_contado is distinct from round(p_efectivo_contado, 2) then
    raise exception 'El efectivo contado no es válido';
  end if;
  if p_observaciones is not null and char_length(btrim(p_observaciones)) > 500 then
    raise exception 'La observación es demasiado larga';
  end if;

  select id into v_sesion
  from public.sesiones_caja
  where tenant_id = v_tenant and estado = 'abierta'
  for update;
  if v_sesion is null then
    raise exception 'No hay una caja abierta';
  end if;
  v_esperado := public.efectivo_esperado(v_sesion);
  perform set_config('app.venta_interna', 'si', true);
  update public.sesiones_caja
     set estado = 'cerrada',
         cerrada_por = v_usuario,
         cerrada_en = now(),
         efectivo_contado = p_efectivo_contado,
         observaciones_cierre = nullif(btrim(p_observaciones), ''),
         efectivo_esperado = v_esperado,
         diferencia = p_efectivo_contado - v_esperado
   where id = v_sesion;
  insert into public.auditoria (tenant_id, usuario_id, accion, entidad, entidad_id, detalle)
  values (
    v_tenant, v_usuario, 'caja_cerrada', 'sesiones_caja', v_sesion,
    jsonb_build_object('esperado', v_esperado, 'contado', p_efectivo_contado, 'diferencia', p_efectivo_contado - v_esperado)
  );
  return jsonb_build_object('sesionId', v_sesion, 'esperado', v_esperado, 'contado', p_efectivo_contado, 'diferencia', p_efectivo_contado - v_esperado);
end $$;

create or replace function public.confirmar_venta(
  p_clave uuid,
  p_items jsonb,
  p_descuento_tipo text,
  p_descuento_valor numeric,
  p_pagos jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_usuario uuid := auth.uid();
  v_tenant uuid;
  v_rol public.rol_usuario;
  v_puede boolean;
  v_activo boolean;
  v_sesion uuid;
  v_item jsonb;
  v_ids uuid[] := '{}';
  v_pieza record;
  v_subtotal numeric(12,2) := 0;
  v_descuento_items numeric(12,2) := 0;
  v_descuento_venta numeric(12,2) := 0;
  v_total numeric(12,2) := 0;
  v_base_item numeric(12,2);
  v_desc_item numeric(12,2);
  v_pago record;
  v_importe numeric(12,2);
  v_recibido numeric(12,2);
  v_vuelto numeric(12,2);
  v_suma numeric(12,2) := 0;
  v_mayor numeric(12,2) := -1;
  v_medio public.medio_pago;
  v_pagos integer := 0;
  v_venta uuid;
  v_numero integer;
  v_numero_txt text;
  v_zona text;
  v_local timestamp;
  v_turno public.turno;
  v_autoriza uuid;
  v_existente uuid;
begin
  if v_usuario is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  if p_clave is null then
    raise exception 'Falta la clave de la venta';
  end if;
  select tenant_id, rol, puede_descontar, activo
    into v_tenant, v_rol, v_puede, v_activo
  from public.users where id = v_usuario;
  if v_tenant is null or v_activo is distinct from true then
    raise exception 'Tu usuario no está activo';
  end if;

  select id into v_existente
  from public.ventas
  where tenant_id = v_tenant and offline_id = p_clave;
  if v_existente is not null then
    return public.venta_resumen(v_existente, true);
  end if;

  if jsonb_typeof(p_items) is distinct from 'array'
     or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 100 then
    raise exception 'La venta no tiene prendas válidas';
  end if;
  if (
    select count(*) from jsonb_array_elements(p_items)
  ) is distinct from (
    select count(distinct elem->>'piezaId') from jsonb_array_elements(p_items) elem
  ) then
    raise exception 'La misma unidad está dos veces en la venta';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if coalesce(v_item->>'piezaId', '') !~ '^[0-9a-f-]{36}$' then
      raise exception 'La prenda no es válida';
    end if;
    v_ids := v_ids || (v_item->>'piezaId')::uuid;
  end loop;

  select s.id into v_sesion
  from public.sesiones_caja s
  where s.tenant_id = v_tenant and s.estado = 'abierta'
  for update;
  if v_sesion is null then
    raise exception 'Abrí la caja antes de vender';
  end if;

  perform 1
  from public.piezas
  where tenant_id = v_tenant and id = any(v_ids)
  order by id
  for update;

  if (
    select count(*) from public.piezas
    where tenant_id = v_tenant and id = any(v_ids) and estado in ('en_stock', 'en_oferta')
  ) is distinct from cardinality(v_ids) then
    select id into v_existente
    from public.ventas
    where tenant_id = v_tenant and offline_id = p_clave;
    if v_existente is not null then
      return public.venta_resumen(v_existente, true);
    end if;
    raise exception 'Hay prendas que no están disponibles';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    select
      case
        when estado = 'en_oferta' and precio_oferta is not null and precio_oferta > 0 then precio_oferta
        else precio_venta
      end as lista,
      precio_compra
    into v_pieza
    from public.piezas
    where id = (v_item->>'piezaId')::uuid and tenant_id = v_tenant;

    v_base_item := v_pieza.lista;
    if v_base_item is null or v_base_item < 0 then
      raise exception 'La prenda no tiene un precio de venta';
    end if;
    v_desc_item := public.monto_descuento(v_base_item, coalesce(v_item->>'tipo', 'ninguno'), nullif(v_item->>'valor', '')::numeric);
    v_subtotal := v_subtotal + v_base_item;
    v_descuento_items := v_descuento_items + v_desc_item;
  end loop;

  v_descuento_venta := public.monto_descuento(
    v_subtotal - v_descuento_items,
    coalesce(p_descuento_tipo, 'ninguno'),
    coalesce(p_descuento_valor, 0)
  );
  v_total := v_subtotal - v_descuento_items - v_descuento_venta;
  if v_total < 0 then
    raise exception 'El total no puede ser negativo';
  end if;
  if v_descuento_items + v_descuento_venta > 0 and v_rol is distinct from 'dueno' and v_puede is distinct from true then
    raise exception 'No estás autorizado a aplicar descuentos';
  end if;
  v_autoriza := case when v_descuento_items + v_descuento_venta > 0 then v_usuario else null end;

  if v_total > 0 and (jsonb_typeof(p_pagos) is distinct from 'array' or jsonb_array_length(p_pagos) = 0) then
    raise exception 'Indicá cómo se cobra la venta';
  end if;
  if coalesce(jsonb_typeof(p_pagos), 'array') = 'array' then
    for v_pago in select value from jsonb_array_elements(coalesce(p_pagos, '[]'::jsonb))
    loop
      if coalesce(v_pago.value->>'medio', '') not in ('efectivo', 'debito', 'credito', 'transferencia', 'billetera_virtual') then
        raise exception 'El medio de pago no es válido';
      end if;
      v_importe := round(nullif(v_pago.value->>'importe', '')::numeric, 2);
      if v_importe is null or v_importe <= 0 or v_importe is distinct from (v_pago.value->>'importe')::numeric then
        raise exception 'El importe del pago no es válido';
      end if;
      if v_pago.value->>'medio' = 'efectivo' then
        v_recibido := (v_pago.value->>'recibido')::numeric;
        if v_recibido is null or v_recibido < v_importe or v_recibido is distinct from round(v_recibido, 2) then
          raise exception 'El efectivo recibido no alcanza';
        end if;
        v_vuelto := v_recibido - v_importe;
      else
        if v_pago.value ? 'recibido' or coalesce((v_pago.value->>'vuelto')::numeric, 0) <> 0 then
          raise exception 'El vuelto solo corresponde al efectivo';
        end if;
        v_recibido := null;
        v_vuelto := 0;
      end if;
      v_suma := v_suma + v_importe;
      v_pagos := v_pagos + 1;
      if v_importe > v_mayor then
        v_mayor := v_importe;
        v_medio := (v_pago.value->>'medio')::public.medio_pago;
      end if;
    end loop;
  end if;
  if v_suma is distinct from v_total then
    raise exception 'Los pagos no coinciden con el total';
  end if;
  if v_total = 0 then
    v_medio := 'efectivo';
  end if;

  v_zona := public.zona_comercio();
  v_local := now() at time zone v_zona;
  v_turno := case when extract(hour from v_local) < 14 then 'manana'::public.turno else 'tarde'::public.turno end;

  perform set_config('app.venta_interna', 'si', true);
  perform set_config('app.ajuste_interno', 'si', true);

  begin
    insert into public.contadores_venta as c (tenant_id, ultimo)
    values (v_tenant, 1)
    on conflict (tenant_id) do update set ultimo = c.ultimo + 1
    returning ultimo into v_numero;
    v_numero_txt := lpad(v_numero::text, 6, '0');

    insert into public.ventas (
      tenant_id, vendedor_id, turno, subtotal, recargo, descuento, total,
      medio_pago, pago_combinado, comprobante_tipo, comprobante_numero,
      estado, offline_id, sesion_id, descuento_autorizado_por
    ) values (
      v_tenant, v_usuario, v_turno, v_subtotal, 0, v_descuento_venta, v_total,
      v_medio, v_pagos > 1, 'interno', v_numero_txt,
      'confirmada', p_clave, v_sesion, v_autoriza
    ) returning id into v_venta;

    for v_item in select value from jsonb_array_elements(p_items)
    loop
      select
        id,
        case
          when estado = 'en_oferta' and precio_oferta is not null and precio_oferta > 0 then precio_oferta
          else precio_venta
        end as lista,
        precio_compra
      into v_pieza
      from public.piezas
      where id = (v_item->>'piezaId')::uuid and tenant_id = v_tenant
      for update;

      v_desc_item := public.monto_descuento(v_pieza.lista, coalesce(v_item->>'tipo', 'ninguno'), nullif(v_item->>'valor', '')::numeric);
      insert into public.venta_items (venta_id, tenant_id, pieza_id, precio_venta_momento, precio_compra_momento, descuento)
      values (v_venta, v_tenant, v_pieza.id, v_pieza.lista, v_pieza.precio_compra, v_desc_item);
      insert into public.movimientos_stock (tenant_id, pieza_id, usuario_id, tipo, cantidad, motivo, clave)
      values (v_tenant, v_pieza.id, v_usuario, 'ajuste', -1, 'venta', v_venta::text || ':' || v_pieza.id::text);
    end loop;

    if coalesce(jsonb_typeof(p_pagos), 'array') = 'array' then
      for v_pago in select value from jsonb_array_elements(coalesce(p_pagos, '[]'::jsonb))
      loop
        v_importe := (v_pago.value->>'importe')::numeric;
        if v_pago.value->>'medio' = 'efectivo' then
          v_recibido := (v_pago.value->>'recibido')::numeric;
          v_vuelto := v_recibido - v_importe;
        else
          v_recibido := null;
          v_vuelto := 0;
        end if;
        insert into public.venta_pagos (tenant_id, venta_id, medio, importe, recibido, vuelto)
        values (v_tenant, v_venta, (v_pago.value->>'medio')::public.medio_pago, v_importe, v_recibido, v_vuelto);
      end loop;
    end if;

    insert into public.auditoria (tenant_id, usuario_id, accion, entidad, entidad_id, detalle)
    values (
      v_tenant, v_usuario, 'venta_confirmada', 'ventas', v_venta,
      jsonb_build_object('numero', v_numero_txt, 'total', v_total, 'piezas', to_jsonb(v_ids), 'descuentos', v_descuento_items + v_descuento_venta)
    );
  exception
    when unique_violation then
      select id into v_existente
      from public.ventas
      where tenant_id = v_tenant and offline_id = p_clave;
      if v_existente is null then
        raise;
      end if;
      return public.venta_resumen(v_existente, true);
  end;

  return public.venta_resumen(v_venta, false);
end $$;

create or replace function public.indicadores_ventas()
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant uuid := public.current_tenant();
  v_zona text;
  v_desde timestamptz;
  v_operaciones integer;
  v_total numeric;
begin
  if v_tenant is null then
    return jsonb_build_object('operaciones', 0, 'total', 0);
  end if;
  v_zona := public.zona_comercio();
  v_desde := date_trunc('day', now() at time zone v_zona) at time zone v_zona;
  select count(*)::integer, coalesce(sum(total), 0)
    into v_operaciones, v_total
  from public.ventas
  where tenant_id = v_tenant
    and estado = 'confirmada'
    and fecha >= v_desde;
  return jsonb_build_object('operaciones', v_operaciones, 'total', v_total);
end $$;

revoke all on function public.monto_descuento(numeric, text, numeric) from public, anon, authenticated;
revoke all on function public.crear_caja_principal() from public, anon, authenticated;
revoke all on function public.exigir_operacion_interna() from public, anon, authenticated;
revoke all on function public.venta_inmutable() from public, anon, authenticated;
revoke all on function public.sesion_cerrada_inmutable() from public, anon, authenticated;
revoke all on function public.efectivo_esperado(uuid) from public, anon, authenticated;

revoke all on function public.zona_comercio() from public, anon;
revoke all on function public.venta_resumen(uuid, boolean) from public, anon;
revoke all on function public.abrir_caja(numeric, text) from public, anon;
revoke all on function public.resumen_caja() from public, anon;
revoke all on function public.movimiento_caja(text, numeric, text) from public, anon;
revoke all on function public.cerrar_caja(numeric, text) from public, anon;
revoke all on function public.confirmar_venta(uuid, jsonb, text, numeric, jsonb) from public, anon;
revoke all on function public.indicadores_ventas() from public, anon;

grant execute on function public.zona_comercio() to authenticated;
grant execute on function public.venta_resumen(uuid, boolean) to authenticated;
grant execute on function public.abrir_caja(numeric, text) to authenticated;
grant execute on function public.resumen_caja() to authenticated;
grant execute on function public.movimiento_caja(text, numeric, text) to authenticated;
grant execute on function public.cerrar_caja(numeric, text) to authenticated;
grant execute on function public.confirmar_venta(uuid, jsonb, text, numeric, jsonb) to authenticated;
grant execute on function public.indicadores_ventas() to authenticated;

revoke insert, update, delete on public.ventas from authenticated;
revoke insert, update, delete on public.venta_items from authenticated;
revoke select (precio_compra_momento) on public.venta_items from authenticated;

alter table public.cajas enable row level security;
alter table public.cajas force row level security;
alter table public.sesiones_caja enable row level security;
alter table public.sesiones_caja force row level security;
alter table public.movimientos_caja enable row level security;
alter table public.movimientos_caja force row level security;
alter table public.venta_pagos enable row level security;
alter table public.venta_pagos force row level security;
alter table public.auditoria enable row level security;
alter table public.auditoria force row level security;
alter table public.contadores_venta enable row level security;
alter table public.contadores_venta force row level security;

create policy cajas_select on public.cajas
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy sesiones_select on public.sesiones_caja
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy movimientos_caja_select on public.movimientos_caja
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy venta_pagos_select on public.venta_pagos
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy auditoria_select on public.auditoria
  for select to authenticated
  using (tenant_id = public.current_tenant());

grant select on public.cajas to authenticated;
grant select on public.sesiones_caja to authenticated;
grant select on public.movimientos_caja to authenticated;
grant select on public.venta_pagos to authenticated;
grant select on public.auditoria to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('0012', 'ventas_caja')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
