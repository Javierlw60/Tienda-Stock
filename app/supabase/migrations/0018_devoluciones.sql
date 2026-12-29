-- Devoluciones, cambios y reintegros.
-- La venta original no se modifica. El precio actual de la prenda no se usa
-- para calcular lo que se reintegra.

alter table public.venta_items
  add column if not exists condicion_comercial text not null default 'normal',
  add column if not exists cambio_voluntario boolean not null default true;

alter table public.venta_items
  drop constraint if exists venta_items_condicion_ok;

alter table public.venta_items
  add constraint venta_items_condicion_ok
  check (condicion_comercial in ('normal', 'promocion', 'oferta_antiguedad', 'liquidacion'));

create or replace function public.snapshot_condicion_venta()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_estado public.estado_pieza;
begin
  select estado into v_estado
  from public.piezas
  where id = new.pieza_id and tenant_id = new.tenant_id;
  if new.condicion_comercial is null or new.condicion_comercial = 'normal' then
    new.condicion_comercial := case when v_estado = 'en_oferta' then 'oferta_antiguedad' else 'normal' end;
  end if;
  if new.cambio_voluntario is null then
    new.cambio_voluntario := true;
  end if;
  return new;
end $$;

drop trigger if exists trg_snapshot_condicion_venta on public.venta_items;
create trigger trg_snapshot_condicion_venta
before insert on public.venta_items
for each row execute function public.snapshot_condicion_venta();

alter table public.sesiones_caja
  add column if not exists motivo_apertura text;

create table if not exists public.operaciones_devolucion (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  venta_id uuid not null references public.ventas(id),
  venta_nueva_id uuid references public.ventas(id),
  clave uuid not null,
  tipo text not null check (tipo in ('devolucion', 'cambio')),
  motivo public.motivo_devolucion not null,
  decision text not null check (decision in ('aceptada', 'rechazada')),
  fundamento text not null check (char_length(btrim(fundamento)) between 3 and 500),
  observaciones text check (observaciones is null or char_length(observaciones) <= 500),
  usuario_id uuid not null references public.users(id),
  sesion_id uuid references public.sesiones_caja(id),
  credito numeric(12,2) not null default 0 check (credito >= 0),
  cobrado numeric(12,2) not null default 0 check (cobrado >= 0),
  reintegrado numeric(12,2) not null default 0 check (reintegrado >= 0),
  comprobante_numero text not null,
  created_at timestamptz not null default now(),
  unique (tenant_id, clave),
  unique (tenant_id, comprobante_numero)
);

create table if not exists public.contadores_devolucion (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  ultimo integer not null check (ultimo >= 0)
);

alter table public.devoluciones
  add column if not exists operacion_id uuid references public.operaciones_devolucion(id),
  add column if not exists venta_item_id uuid references public.venta_items(id),
  add column if not exists decision text,
  add column if not exists destino text,
  add column if not exists importe_neto numeric(12,2),
  add column if not exists condicion_comercial text,
  add column if not exists cambio_voluntario boolean,
  add column if not exists observaciones text;

create unique index if not exists devoluciones_unidad_aceptada
  on public.devoluciones (venta_id, pieza_id)
  where decision = 'aceptada';

create table if not exists public.reintegros_devolucion (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  operacion_id uuid not null references public.operaciones_devolucion(id),
  medio public.medio_pago not null,
  importe numeric(12,2) not null check (importe > 0),
  estado text not null check (estado in ('registrado', 'pendiente', 'realizado')),
  sugerido boolean not null default true,
  motivo_excepcion text check (motivo_excepcion is null or char_length(motivo_excepcion) <= 300),
  responsable_id uuid not null references public.users(id),
  movimiento_id uuid references public.movimientos_caja(id),
  created_at timestamptz not null default now(),
  realizado_en timestamptz
);

create table if not exists public.fotos_devolucion (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  operacion_id uuid not null references public.operaciones_devolucion(id),
  pieza_id uuid references public.piezas(id),
  ruta text not null,
  created_at timestamptz not null default now()
);

create index if not exists operaciones_devolucion_venta on public.operaciones_devolucion (tenant_id, created_at desc);
create index if not exists reintegros_operacion on public.reintegros_devolucion (operacion_id);

drop trigger if exists trg_aplicar_devolucion on public.devoluciones;

create or replace function public.aplicar_devolucion()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if current_setting('app.devolucion_interna', true) is distinct from 'si' then
    raise exception 'La devolución se confirma desde el módulo de devoluciones';
  end if;
  return new;
end $$;

create trigger trg_aplicar_devolucion
after insert on public.devoluciones
for each row execute function public.aplicar_devolucion();

create or replace function public.creditos_venta(p_venta uuid)
returns table (
  venta_item_id uuid,
  pieza_id uuid,
  neto numeric,
  condicion text,
  cambio_voluntario boolean
)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant uuid := public.current_tenant();
  v_descuento numeric(12,2);
  v_base numeric(12,2);
  v_asignado numeric(12,2) := 0;
  v_fila record;
  v_parte numeric(12,2);
  v_n integer := 0;
  v_total integer;
begin
  if v_tenant is null then
    return;
  end if;
  select v.descuento into v_descuento
  from public.ventas v
  where v.id = p_venta and v.tenant_id = v_tenant and v.estado = 'confirmada';
  if not found then
    return;
  end if;
  select coalesce(sum(i.precio_venta_momento - i.descuento), 0), count(*)
    into v_base, v_total
  from public.venta_items i
  where i.venta_id = p_venta and i.tenant_id = v_tenant;
  if v_base <= 0 then
    v_descuento := 0;
  end if;

  for v_fila in
    select i.id, i.pieza_id, (i.precio_venta_momento - i.descuento) as bruto,
           i.condicion_comercial, i.cambio_voluntario
    from public.venta_items i
    where i.venta_id = p_venta and i.tenant_id = v_tenant
    order by i.id
  loop
    v_n := v_n + 1;
    if v_n = v_total then
      v_parte := v_descuento - v_asignado;
    else
      v_parte := round(v_descuento * v_fila.bruto / v_base, 2);
      v_asignado := v_asignado + v_parte;
    end if;
    venta_item_id := v_fila.id;
    pieza_id := v_fila.pieza_id;
    neto := v_fila.bruto - v_parte;
    condicion := v_fila.condicion_comercial;
    cambio_voluntario := v_fila.cambio_voluntario;
    return next;
  end loop;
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

create or replace function public.abrir_caja(
  p_efectivo_inicial numeric,
  p_observaciones text default null,
  p_motivo_apertura text default null
)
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
  v_motivo text := nullif(btrim(coalesce(p_motivo_apertura, '')), '');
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
  if v_motivo is not null and char_length(v_motivo) > 300 then
    raise exception 'El motivo de apertura es demasiado largo';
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
  insert into public.sesiones_caja (
    tenant_id, caja_id, estado, abierta_por, efectivo_inicial, observaciones_apertura, motivo_apertura
  ) values (
    v_tenant, v_caja, 'abierta', v_usuario, p_efectivo_inicial, nullif(btrim(p_observaciones), ''), v_motivo
  ) returning id into v_sesion;

  insert into public.auditoria (tenant_id, usuario_id, accion, entidad, entidad_id, detalle)
  values (
    v_tenant, v_usuario, 'caja_abierta', 'sesiones_caja', v_sesion,
    jsonb_build_object('efectivoInicial', p_efectivo_inicial, 'motivoApertura', v_motivo)
  );

  return jsonb_build_object('sesionId', v_sesion, 'cajaId', v_caja);
end $$;

drop function if exists public.abrir_caja(numeric, text);

create or replace function public.exigir_devolucion_interna()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if current_setting('app.devolucion_interna', true) is distinct from 'si' then
    raise exception 'La devolución se confirma desde el módulo de devoluciones';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_operacion_devolucion_interna on public.operaciones_devolucion;
create trigger trg_operacion_devolucion_interna
before insert or update or delete on public.operaciones_devolucion
for each row execute function public.exigir_devolucion_interna();

drop trigger if exists trg_reintegro_interno on public.reintegros_devolucion;
create trigger trg_reintegro_interno
before insert or update or delete on public.reintegros_devolucion
for each row execute function public.exigir_devolucion_interna();

drop trigger if exists trg_foto_devolucion_interna on public.fotos_devolucion;
create trigger trg_foto_devolucion_interna
before insert or update or delete on public.fotos_devolucion
for each row execute function public.exigir_devolucion_interna();

create or replace function public.exigir_linea_devolucion()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if current_setting('app.devolucion_interna', true) is distinct from 'si' then
    raise exception 'La devolución se confirma desde el módulo de devoluciones';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists trg_linea_devolucion_interna on public.devoluciones;
create trigger trg_linea_devolucion_interna
before insert or update or delete on public.devoluciones
for each row execute function public.exigir_linea_devolucion();

create or replace function public.buscar_ventas_devolucion(
  p_texto text default null,
  p_desde date default null,
  p_hasta date default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant uuid := public.current_tenant();
  v_texto text := lower(btrim(coalesce(p_texto, '')));
  v_zona text := public.zona_comercio();
begin
  if v_tenant is null then
    raise exception 'Sesión inválida';
  end if;
  return coalesce((
    select jsonb_agg(fila order by fila->>'fecha' desc)
    from (
      select jsonb_build_object(
        'id', v.id,
        'numero', v.comprobante_numero,
        'fecha', v.fecha,
        'total', v.total,
        'unidades', (
          select count(*) from public.venta_items i where i.venta_id = v.id
        )
      ) as fila
      from public.ventas v
      where v.tenant_id = v_tenant
        and v.estado = 'confirmada'
        and (p_desde is null or (v.fecha at time zone v_zona)::date >= p_desde)
        and (p_hasta is null or (v.fecha at time zone v_zona)::date <= p_hasta)
        and (
          v_texto = ''
          or lower(coalesce(v.comprobante_numero, '')) like '%' || v_texto || '%'
          or exists (
            select 1
            from public.venta_items i
            join public.piezas p on p.id = i.pieza_id
            where i.venta_id = v.id
              and (
                p.codigo::text = v_texto
                or lower(p.nombre_generico) like '%' || v_texto || '%'
              )
          )
        )
      order by v.fecha desc
      limit 30
    ) q
  ), '[]'::jsonb);
end $$;

create or replace function public.venta_para_devolucion(p_venta uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant uuid := public.current_tenant();
  v_venta public.ventas%rowtype;
begin
  if v_tenant is null then
    raise exception 'Sesión inválida';
  end if;
  select * into v_venta
  from public.ventas
  where id = p_venta and tenant_id = v_tenant and estado = 'confirmada';
  if not found then
    raise exception 'La venta no pertenece a esta tienda';
  end if;

  return jsonb_build_object(
    'id', v_venta.id,
    'numero', v_venta.comprobante_numero,
    'fecha', v_venta.fecha,
    'subtotal', v_venta.subtotal,
    'descuento', v_venta.descuento,
    'total', v_venta.total,
    'pagos', coalesce((
      select jsonb_agg(jsonb_build_object('medio', pg.medio, 'importe', pg.importe) order by pg.medio)
      from public.venta_pagos pg where pg.venta_id = v_venta.id
    ), '[]'::jsonb),
    'reintegrado', coalesce((
      select sum(o.reintegrado) from public.operaciones_devolucion o
      where o.venta_id = v_venta.id and o.decision = 'aceptada'
    ), 0),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'ventaItemId', c.venta_item_id,
        'piezaId', c.pieza_id,
        'codigo', p.codigo,
        'nombre', p.nombre_generico,
        'talle', p.talle,
        'color', p.color,
        'estado', p.estado,
        'neto', c.neto,
        'condicion', c.condicion,
        'cambioVoluntario', c.cambio_voluntario,
        'devuelta', exists (
          select 1 from public.devoluciones d
          where d.venta_id = v_venta.id and d.pieza_id = c.pieza_id and d.decision = 'aceptada'
        )
      ) order by p.codigo)
      from public.creditos_venta(v_venta.id) c
      join public.piezas p on p.id = c.pieza_id
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.confirmar_operacion_comercial(
  p_clave uuid,
  p_venta uuid,
  p_tipo text,
  p_motivo text,
  p_decision text,
  p_fundamento text,
  p_observaciones text,
  p_lineas jsonb,
  p_reintegros jsonb,
  p_entregas jsonb,
  p_fotos jsonb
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
  v_activo boolean;
  v_venta public.ventas%rowtype;
  v_existente uuid;
  v_operacion uuid;
  v_numero integer;
  v_numero_txt text;
  v_linea jsonb;
  v_credito record;
  v_pieza public.piezas%rowtype;
  v_credito_total numeric(12,2) := 0;
  v_ya numeric(12,2) := 0;
  v_reintegro jsonb;
  v_suma_reintegro numeric(12,2) := 0;
  v_medio public.medio_pago;
  v_importe numeric(12,2);
  v_estado_reintegro text;
  v_sesion uuid;
  v_esperado numeric(12,2);
  v_mov uuid;
  v_entrega jsonb;
  v_nueva uuid;
  v_precio_nuevo numeric(12,2) := 0;
  v_diferencia numeric(12,2) := 0;
  v_cobrado numeric(12,2) := 0;
  v_ids uuid[] := '{}';
  v_destino text;
  v_foto jsonb;
  v_pago_total numeric(12,2);
begin
  if v_usuario is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  if p_clave is null then
    raise exception 'Falta la clave de la operación';
  end if;
  select tenant_id, rol, activo into v_tenant, v_rol, v_activo
  from public.users where id = v_usuario;
  if v_tenant is null or v_activo is distinct from true then
    raise exception 'Tu usuario no está activo';
  end if;

  if p_tipo not in ('devolucion', 'cambio') then
    raise exception 'El tipo de operación no es válido';
  end if;
  if p_motivo not in ('defecto', 'cambio', 'error_carga', 'otro') then
    raise exception 'El motivo no es válido';
  end if;
  if p_decision not in ('aceptada', 'rechazada') then
    raise exception 'La decisión no es válida';
  end if;
  if p_fundamento is null or char_length(btrim(p_fundamento)) < 3 then
    raise exception 'La decisión necesita un fundamento';
  end if;
  if jsonb_typeof(p_lineas) is distinct from 'array' or jsonb_array_length(p_lineas) = 0 then
    raise exception 'Elegí al menos una unidad';
  end if;

  select * into v_venta
  from public.ventas
  where id = p_venta and tenant_id = v_tenant
  for update;
  if not found or v_venta.estado is distinct from 'confirmada' then
    raise exception 'La venta no pertenece a esta tienda';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_tenant::text), hashtext(p_clave::text));

  select id into v_existente
  from public.operaciones_devolucion
  where tenant_id = v_tenant and clave = p_clave;
  if v_existente is not null then
    return public.resumen_devolucion(v_existente);
  end if;

  for v_linea in select value from jsonb_array_elements(p_lineas)
  loop
    if coalesce(v_linea->>'piezaId', '') !~ '^[0-9a-f-]{36}$' then
      raise exception 'La prenda no es válida';
    end if;
    v_ids := v_ids || (v_linea->>'piezaId')::uuid;
  end loop;
  if cardinality(v_ids) is distinct from (select count(distinct x) from unnest(v_ids) x) then
    raise exception 'La misma unidad está dos veces';
  end if;

  perform 1 from public.piezas
  where tenant_id = v_tenant and id = any(v_ids)
  order by id
  for update;

  for v_linea in select value from jsonb_array_elements(p_lineas)
  loop
    select * into v_credito
    from public.creditos_venta(p_venta)
    where pieza_id = (v_linea->>'piezaId')::uuid;
    if not found then
      raise exception 'La unidad no pertenece a esa venta';
    end if;
    if exists (
      select 1 from public.devoluciones d
      where d.venta_id = p_venta and d.pieza_id = v_credito.pieza_id and d.decision = 'aceptada'
    ) then
      raise exception 'Esa unidad ya fue devuelta en esta venta';
    end if;
    select * into v_pieza from public.piezas where id = v_credito.pieza_id and tenant_id = v_tenant;
    if v_pieza.estado is distinct from 'vendido' then
      raise exception 'La unidad no está vendida';
    end if;
    if p_tipo = 'cambio' and p_motivo = 'cambio' and v_credito.cambio_voluntario is distinct from true then
      raise exception 'Esa unidad no admite un cambio voluntario';
    end if;
    v_destino := coalesce(v_linea->>'destino', 'en_stock');
    if p_decision = 'aceptada' and v_destino not in ('en_stock', 'merma') then
      raise exception 'El destino de la prenda no es válido';
    end if;
    v_credito_total := v_credito_total + v_credito.neto;
  end loop;

  select coalesce(sum(reintegrado), 0) into v_ya
  from public.operaciones_devolucion
  where venta_id = p_venta and decision = 'aceptada';

  if p_decision = 'rechazada' then
    v_credito_total := 0;
  end if;

  if p_tipo = 'cambio' and p_decision = 'aceptada' then
    if jsonb_typeof(p_entregas) is distinct from 'array' or jsonb_array_length(p_entregas) = 0 then
      raise exception 'El cambio necesita la prenda que se entrega';
    end if;
    for v_entrega in select value from jsonb_array_elements(p_entregas)
    loop
      select * into v_pieza
      from public.piezas
      where id = (v_entrega->>'piezaId')::uuid and tenant_id = v_tenant
      for update;
      if not found or v_pieza.estado not in ('en_stock', 'en_oferta') then
        raise exception 'La prenda que se entrega no está disponible';
      end if;
      v_precio_nuevo := v_precio_nuevo + case
        when v_pieza.estado = 'en_oferta' and v_pieza.precio_oferta is not null and v_pieza.precio_oferta > 0 then v_pieza.precio_oferta
        else v_pieza.precio_venta
      end;
    end loop;
    v_diferencia := v_precio_nuevo - v_credito_total;
    if v_diferencia > 0 then
      v_cobrado := v_diferencia;
      v_credito_total := 0;
    elsif v_diferencia < 0 then
      v_credito_total := -v_diferencia;
      v_cobrado := 0;
    else
      v_credito_total := 0;
      v_cobrado := 0;
    end if;
  end if;

  if p_decision = 'aceptada' and v_ya + v_credito_total > v_venta.total then
    raise exception 'El reintegro supera lo cobrado en la venta';
  end if;

  if p_decision = 'aceptada' and v_credito_total > 0 then
    if jsonb_typeof(p_reintegros) is distinct from 'array' or jsonb_array_length(p_reintegros) = 0 then
      raise exception 'Indicá cómo se reintegra';
    end if;
    for v_reintegro in select value from jsonb_array_elements(p_reintegros)
    loop
      if coalesce(v_reintegro->>'medio', '') not in ('efectivo', 'debito', 'credito', 'transferencia', 'billetera_virtual') then
        raise exception 'El medio de reintegro no es válido';
      end if;
      v_importe := round((v_reintegro->>'importe')::numeric, 2);
      if v_importe is null or v_importe <= 0 then
        raise exception 'El importe del reintegro no es válido';
      end if;
      if coalesce((v_reintegro->>'sugerido')::boolean, true) is distinct from true and v_rol is distinct from 'dueno' then
        raise exception 'Solo el dueño puede cambiar la distribución del reintegro';
      end if;
      if coalesce((v_reintegro->>'sugerido')::boolean, true) is distinct from true
         and char_length(btrim(coalesce(v_reintegro->>'motivoExcepcion', ''))) < 3 then
        raise exception 'La excepción del reintegro necesita un motivo';
      end if;
      v_suma_reintegro := v_suma_reintegro + v_importe;
    end loop;
    if v_suma_reintegro is distinct from v_credito_total then
      raise exception 'Los reintegros no coinciden con el importe a devolver';
    end if;
  elsif v_credito_total = 0 and v_cobrado = 0 and coalesce(jsonb_array_length(coalesce(p_reintegros, '[]'::jsonb)), 0) > 0 then
    raise exception 'Esta operación no tiene reintegro';
  end if;

  if p_tipo = 'cambio' and p_decision = 'aceptada' and v_cobrado > 0 then
    select coalesce(sum((pago->>'importe')::numeric), 0) into v_pago_total
    from jsonb_array_elements(coalesce(p_reintegros, '[]'::jsonb)) pago;
    -- El cobro de la diferencia viaja en p_reintegros solo cuando hay reintegro.
    -- Si hay que cobrar, p_entregas trae el pago en cada entrega? Se valida abajo.
    null;
  end if;

  perform set_config('app.devolucion_interna', 'si', true);
  perform set_config('app.ajuste_interno', 'si', true);
  perform set_config('app.venta_interna', 'si', true);

  insert into public.contadores_devolucion as c (tenant_id, ultimo)
  values (v_tenant, 1)
  on conflict (tenant_id) do update set ultimo = c.ultimo + 1
  returning ultimo into v_numero;
  v_numero_txt := 'D-' || lpad(v_numero::text, 6, '0');

  insert into public.operaciones_devolucion (
    tenant_id, venta_id, clave, tipo, motivo, decision, fundamento, observaciones,
    usuario_id, credito, cobrado, reintegrado, comprobante_numero
  ) values (
    v_tenant, p_venta, p_clave, p_tipo, p_motivo::public.motivo_devolucion, p_decision,
    btrim(p_fundamento), nullif(btrim(coalesce(p_observaciones, '')), ''),
    v_usuario, case when p_decision = 'aceptada' then v_credito_total else 0 end,
    v_cobrado, case when p_decision = 'aceptada' then v_credito_total else 0 end, v_numero_txt
  ) returning id into v_operacion;

  for v_linea in select value from jsonb_array_elements(p_lineas)
  loop
    select * into v_credito from public.creditos_venta(p_venta) where pieza_id = (v_linea->>'piezaId')::uuid;
    v_destino := case when p_decision = 'aceptada' then coalesce(v_linea->>'destino', 'en_stock') else null end;
    insert into public.devoluciones (
      tenant_id, venta_id, pieza_id, motivo, reingresa_a_stock, usuario_id,
      operacion_id, venta_item_id, decision, destino, importe_neto,
      condicion_comercial, cambio_voluntario, observaciones
    ) values (
      v_tenant, p_venta, v_credito.pieza_id, p_motivo::public.motivo_devolucion,
      v_destino = 'en_stock', v_usuario, v_operacion, v_credito.venta_item_id,
      p_decision, v_destino, v_credito.neto, v_credito.condicion, v_credito.cambio_voluntario,
      nullif(btrim(coalesce(v_linea->>'observaciones', '')), '')
    );
    if p_decision = 'aceptada' then
      update public.piezas
         set estado = case when v_destino = 'merma' then 'merma'::public.estado_pieza else 'en_stock'::public.estado_pieza end,
             fecha_salida = case when v_destino = 'merma' then current_date else null end
       where id = v_credito.pieza_id and tenant_id = v_tenant and estado = 'vendido';
      if not found then
        raise exception 'La unidad no pudo reingresar';
      end if;
      insert into public.movimientos_stock (tenant_id, pieza_id, usuario_id, tipo, cantidad, motivo, clave)
      values (
        v_tenant, v_credito.pieza_id, v_usuario, 'ajuste',
        case when v_destino = 'merma' then -1 else 1 end,
        case when v_destino = 'merma' then 'devolucion merma' else 'devolucion' end,
        v_operacion::text || ':' || v_credito.pieza_id::text
      );
    end if;
  end loop;

  if p_tipo = 'cambio' and p_decision = 'aceptada' then
    insert into public.contadores_venta as c (tenant_id, ultimo)
    values (v_tenant, 1)
    on conflict (tenant_id) do update set ultimo = c.ultimo + 1
    returning ultimo into v_numero;

    select id into v_sesion
    from public.sesiones_caja
    where tenant_id = v_tenant and estado = 'abierta'
    for update;
    if v_cobrado > 0 and v_sesion is null then
      raise exception 'Abrí la caja antes de cobrar la diferencia';
    end if;

    insert into public.ventas (
      tenant_id, vendedor_id, turno, subtotal, recargo, descuento, total,
      medio_pago, pago_combinado, comprobante_tipo, comprobante_numero,
      estado, offline_id, sesion_id
    ) values (
      v_tenant, v_usuario,
      case when extract(hour from (now() at time zone public.zona_comercio())) < 14 then 'manana'::public.turno else 'tarde'::public.turno end,
      v_precio_nuevo, 0, least(v_precio_nuevo, v_precio_nuevo - v_cobrado), v_cobrado,
      coalesce((p_reintegros->0->>'medio')::public.medio_pago, 'efectivo'),
      coalesce(jsonb_array_length(p_reintegros), 0) > 1,
      'interno', lpad(v_numero::text, 6, '0'),
      'confirmada', p_clave, v_sesion
    ) returning id into v_nueva;

    for v_entrega in select value from jsonb_array_elements(p_entregas)
    loop
      select * into v_pieza from public.piezas where id = (v_entrega->>'piezaId')::uuid and tenant_id = v_tenant for update;
      insert into public.venta_items (venta_id, tenant_id, pieza_id, precio_venta_momento, precio_compra_momento, descuento)
      values (
        v_nueva, v_tenant, v_pieza.id,
        case when v_pieza.estado = 'en_oferta' and v_pieza.precio_oferta is not null then v_pieza.precio_oferta else v_pieza.precio_venta end,
        v_pieza.precio_compra, 0
      );
      insert into public.movimientos_stock (tenant_id, pieza_id, usuario_id, tipo, cantidad, motivo, clave)
      values (v_tenant, v_pieza.id, v_usuario, 'ajuste', -1, 'cambio', v_nueva::text || ':' || v_pieza.id::text);
    end loop;

    if v_cobrado > 0 then
      if jsonb_typeof(p_reintegros) is distinct from 'array' or jsonb_array_length(p_reintegros) = 0 then
        raise exception 'Indicá cómo se cobra la diferencia';
      end if;
      v_suma_reintegro := 0;
      for v_reintegro in select value from jsonb_array_elements(p_reintegros)
      loop
        v_importe := round((v_reintegro->>'importe')::numeric, 2);
        v_medio := (v_reintegro->>'medio')::public.medio_pago;
        insert into public.venta_pagos (tenant_id, venta_id, medio, importe, recibido, vuelto)
        values (
          v_tenant, v_nueva, v_medio, v_importe,
          case when v_medio = 'efectivo' then v_importe else null end,
          0
        );
        v_suma_reintegro := v_suma_reintegro + v_importe;
      end loop;
      if v_suma_reintegro is distinct from v_cobrado then
        raise exception 'El cobro no coincide con la diferencia';
      end if;
    end if;

    update public.operaciones_devolucion
       set venta_nueva_id = v_nueva
     where id = v_operacion;
  end if;

  if p_decision = 'aceptada' and v_credito_total > 0 then
    for v_reintegro in select value from jsonb_array_elements(p_reintegros)
    loop
      v_medio := (v_reintegro->>'medio')::public.medio_pago;
      v_importe := round((v_reintegro->>'importe')::numeric, 2);
      v_estado_reintegro := coalesce(v_reintegro->>'estado', case when v_medio = 'efectivo' then 'realizado' else 'pendiente' end);
      if v_estado_reintegro not in ('registrado', 'pendiente', 'realizado') then
        raise exception 'El estado del reintegro no es válido';
      end if;
      v_mov := null;
      v_sesion := null;
      if v_medio = 'efectivo' and v_estado_reintegro = 'realizado' then
        select id into v_sesion
        from public.sesiones_caja
        where tenant_id = v_tenant and estado = 'abierta'
        for update;
        if v_sesion is null then
          raise exception 'Abrí la caja antes de entregar el efectivo';
        end if;
        v_esperado := public.efectivo_esperado(v_sesion);
        if v_importe > v_esperado then
          raise exception 'El reintegro supera el efectivo esperado';
        end if;
        insert into public.movimientos_caja (tenant_id, sesion_id, usuario_id, tipo, importe, motivo)
        values (v_tenant, v_sesion, v_usuario, 'egreso', v_importe, 'Reintegro ' || v_numero_txt)
        returning id into v_mov;
      elsif v_medio = 'efectivo' and v_estado_reintegro = 'realizado' then
        null;
      end if;
      if v_medio <> 'efectivo' and v_estado_reintegro = 'realizado' then
        v_estado_reintegro := 'pendiente';
      end if;
      insert into public.reintegros_devolucion (
        tenant_id, operacion_id, medio, importe, estado, sugerido, motivo_excepcion,
        responsable_id, movimiento_id, realizado_en
      ) values (
        v_tenant, v_operacion, v_medio, v_importe, v_estado_reintegro,
        coalesce((v_reintegro->>'sugerido')::boolean, true),
        nullif(btrim(coalesce(v_reintegro->>'motivoExcepcion', '')), ''),
        v_usuario, v_mov,
        case when v_estado_reintegro = 'realizado' then now() else null end
      );
    end loop;
    update public.operaciones_devolucion set sesion_id = v_sesion where id = v_operacion and v_sesion is not null;
  end if;

  if jsonb_typeof(p_fotos) = 'array' then
    for v_foto in select value from jsonb_array_elements(p_fotos)
    loop
      if coalesce(v_foto->>'ruta', '') not like v_tenant::text || '/devoluciones/%' then
        raise exception 'La foto del estado recibido no es válida';
      end if;
      insert into public.fotos_devolucion (tenant_id, operacion_id, pieza_id, ruta)
      values (v_tenant, v_operacion, nullif(v_foto->>'piezaId', '')::uuid, v_foto->>'ruta');
    end loop;
  end if;

  insert into public.auditoria (tenant_id, usuario_id, accion, entidad, entidad_id, detalle)
  values (
    v_tenant, v_usuario, 'devolucion_confirmada', 'operaciones_devolucion', v_operacion,
    jsonb_build_object('venta', p_venta, 'tipo', p_tipo, 'decision', p_decision, 'credito', v_credito_total, 'cobrado', v_cobrado)
  );

  return public.resumen_devolucion(v_operacion);
end $$;

create or replace function public.marcar_reintegro_realizado(p_reintegro uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_usuario uuid := auth.uid();
  v_tenant uuid;
  v_fila public.reintegros_devolucion%rowtype;
  v_sesion uuid;
  v_esperado numeric(12,2);
  v_mov uuid;
  v_operacion uuid;
begin
  if v_usuario is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select tenant_id into v_tenant from public.users where id = v_usuario and activo;
  select * into v_fila
  from public.reintegros_devolucion
  where id = p_reintegro and tenant_id = v_tenant
  for update;
  if not found then
    raise exception 'El reintegro no pertenece a esta tienda';
  end if;
  if v_fila.estado = 'realizado' then
    return public.resumen_devolucion(v_fila.operacion_id);
  end if;

  perform set_config('app.devolucion_interna', 'si', true);
  perform set_config('app.venta_interna', 'si', true);
  v_mov := null;
  if v_fila.medio = 'efectivo' then
    select id into v_sesion
    from public.sesiones_caja
    where tenant_id = v_tenant and estado = 'abierta'
    for update;
    if v_sesion is null then
      raise exception 'Abrí la caja antes de entregar el efectivo';
    end if;
    v_esperado := public.efectivo_esperado(v_sesion);
    if v_fila.importe > v_esperado then
      raise exception 'El reintegro supera el efectivo esperado';
    end if;
    insert into public.movimientos_caja (tenant_id, sesion_id, usuario_id, tipo, importe, motivo)
    values (v_tenant, v_sesion, v_usuario, 'egreso', v_fila.importe, 'Reintegro pendiente')
    returning id into v_mov;
  end if;

  update public.reintegros_devolucion
     set estado = 'realizado',
         movimiento_id = coalesce(v_mov, movimiento_id),
         realizado_en = now(),
         responsable_id = v_usuario
   where id = v_fila.id;

  return public.resumen_devolucion(v_fila.operacion_id);
end $$;

create or replace function public.resumen_devolucion(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant uuid := public.current_tenant();
  v_op public.operaciones_devolucion%rowtype;
begin
  select * into v_op from public.operaciones_devolucion where id = p_id and tenant_id = v_tenant;
  if not found then
    raise exception 'La devolución no pertenece a esta tienda';
  end if;
  return jsonb_build_object(
    'id', v_op.id,
    'numero', v_op.comprobante_numero,
    'tipo', v_op.tipo,
    'motivo', v_op.motivo,
    'decision', v_op.decision,
    'fundamento', v_op.fundamento,
    'observaciones', v_op.observaciones,
    'fecha', v_op.created_at,
    'credito', v_op.credito,
    'cobrado', v_op.cobrado,
    'reintegrado', v_op.reintegrado,
    'ventaId', v_op.venta_id,
    'ventaNuevaId', v_op.venta_nueva_id,
    'ventaNumero', (select comprobante_numero from public.ventas where id = v_op.venta_id),
    'ventaNuevaNumero', (select comprobante_numero from public.ventas where id = v_op.venta_nueva_id),
    'responsable', (select nombre from public.users where id = v_op.usuario_id),
    'lineas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'piezaId', d.pieza_id,
        'codigo', p.codigo,
        'nombre', p.nombre_generico,
        'destino', d.destino,
        'decision', d.decision,
        'neto', d.importe_neto,
        'condicion', d.condicion_comercial
      ) order by p.codigo)
      from public.devoluciones d
      join public.piezas p on p.id = d.pieza_id
      where d.operacion_id = v_op.id
    ), '[]'::jsonb),
    'entregas', coalesce((
      select jsonb_agg(jsonb_build_object('piezaId', i.pieza_id, 'codigo', p.codigo, 'nombre', p.nombre_generico, 'precio', i.precio_venta_momento) order by p.codigo)
      from public.venta_items i
      join public.piezas p on p.id = i.pieza_id
      where i.venta_id = v_op.venta_nueva_id
    ), '[]'::jsonb),
    'reintegros', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'medio', r.medio, 'importe', r.importe, 'estado', r.estado,
        'sugerido', r.sugerido, 'motivoExcepcion', r.motivo_excepcion
      ) order by r.created_at)
      from public.reintegros_devolucion r where r.operacion_id = v_op.id
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.historial_devoluciones()
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select coalesce(jsonb_agg(public.resumen_devolucion(o.id) order by o.created_at desc), '[]'::jsonb)
  from public.operaciones_devolucion o
  where o.tenant_id = public.current_tenant()
$$;

create or replace function public.retirar_prueba_devolucion(p_nombre text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_ids uuid[];
  v_ventas uuid[];
  v_movs uuid[];
begin
  if coalesce(auth.role(), '') is distinct from 'service_role' then
    raise exception 'Solo el laboratorio puede retirar una prueba';
  end if;
  if p_nombre is null or p_nombre not like 'Prueba devolución%' then
    raise exception 'El nombre de prueba no es válido';
  end if;
  select array_agg(id) into v_ids from public.piezas where nombre_generico = p_nombre;
  if v_ids is null then
    return;
  end if;
  select array_agg(distinct venta_id) into v_ventas
  from public.venta_items
  where pieza_id = any(v_ids);
  perform set_config('app.devolucion_interna', 'si', true);
  perform set_config('app.venta_interna', 'si', true);
  perform set_config('app.ajuste_interno', 'si', true);
  perform set_config('app.laboratorio_limpieza', 'si', true);
  delete from public.fotos_devolucion where operacion_id in (
    select operacion_id from public.devoluciones where pieza_id = any(v_ids)
  );
  select array_agg(movimiento_id) into v_movs
  from public.reintegros_devolucion
  where movimiento_id is not null
    and operacion_id in (select operacion_id from public.devoluciones where pieza_id = any(v_ids));
  update public.reintegros_devolucion
     set movimiento_id = null
   where operacion_id in (select operacion_id from public.devoluciones where pieza_id = any(v_ids));
  delete from public.movimientos_caja where id = any(v_movs);
  delete from public.reintegros_devolucion where operacion_id in (
    select operacion_id from public.devoluciones where pieza_id = any(v_ids)
  );
  delete from public.devoluciones where pieza_id = any(v_ids);
  delete from public.operaciones_devolucion where venta_id in (
    select venta_id from public.venta_items where pieza_id = any(v_ids)
  ) or venta_nueva_id in (
    select venta_id from public.venta_items where pieza_id = any(v_ids)
  );
  delete from public.venta_pagos where venta_id = any(v_ventas);
  delete from public.venta_items where venta_id = any(v_ventas);
  delete from public.ventas where id = any(v_ventas);
  delete from public.movimientos_stock where pieza_id = any(v_ids);
  delete from public.piezas where id = any(v_ids);
  delete from public.modelos where nombre = p_nombre;
end $$;

alter table public.operaciones_devolucion enable row level security;
alter table public.operaciones_devolucion force row level security;
alter table public.reintegros_devolucion enable row level security;
alter table public.reintegros_devolucion force row level security;
alter table public.fotos_devolucion enable row level security;
alter table public.fotos_devolucion force row level security;
alter table public.contadores_devolucion enable row level security;
alter table public.contadores_devolucion force row level security;

create policy operaciones_devolucion_select on public.operaciones_devolucion
  for select to authenticated using (tenant_id = public.current_tenant());
create policy reintegros_devolucion_select on public.reintegros_devolucion
  for select to authenticated using (tenant_id = public.current_tenant());
create policy fotos_devolucion_select on public.fotos_devolucion
  for select to authenticated using (tenant_id = public.current_tenant());

revoke all on public.operaciones_devolucion from public, anon, authenticated;
revoke all on public.reintegros_devolucion from public, anon, authenticated;
revoke all on public.fotos_devolucion from public, anon, authenticated;
revoke all on public.contadores_devolucion from public, anon, authenticated;
grant select on public.operaciones_devolucion to authenticated;
grant select on public.reintegros_devolucion to authenticated;
grant select on public.fotos_devolucion to authenticated;

revoke insert, update, delete on public.devoluciones from authenticated;

revoke all on function public.buscar_ventas_devolucion(text, date, date) from public, anon;
revoke all on function public.venta_para_devolucion(uuid) from public, anon;
revoke all on function public.confirmar_operacion_comercial(uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, jsonb) from public, anon;
revoke all on function public.marcar_reintegro_realizado(uuid) from public, anon;
revoke all on function public.resumen_devolucion(uuid) from public, anon;
revoke all on function public.historial_devoluciones() from public, anon;
revoke all on function public.creditos_venta(uuid) from public, anon;
revoke all on function public.retirar_prueba_devolucion(text) from public, anon, authenticated;
revoke all on function public.abrir_caja(numeric, text, text) from public, anon;

grant execute on function public.buscar_ventas_devolucion(text, date, date) to authenticated;
grant execute on function public.venta_para_devolucion(uuid) to authenticated;
grant execute on function public.confirmar_operacion_comercial(uuid, uuid, text, text, text, text, text, jsonb, jsonb, jsonb, jsonb) to authenticated;
grant execute on function public.marcar_reintegro_realizado(uuid) to authenticated;
grant execute on function public.resumen_devolucion(uuid) to authenticated;
grant execute on function public.historial_devoluciones() to authenticated;
grant execute on function public.abrir_caja(numeric, text, text) to authenticated;
grant execute on function public.retirar_prueba_devolucion(text) to service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('0018', 'devoluciones')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
