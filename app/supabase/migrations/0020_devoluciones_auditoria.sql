-- Correcciones de la auditoría de devoluciones.
-- El crédito de un canje no es un descuento comercial.
-- La distribución del reintegro la reconstruye la base.

alter table public.ventas
  add column if not exists credito_canje numeric(12,2) not null default 0,
  add column if not exists valor_reconocido numeric(12,2);

alter table public.venta_items
  add column if not exists valor_reconocido numeric(12,2);

alter table public.operaciones_devolucion
  add column if not exists valor_devuelto numeric(12,2) not null default 0,
  add column if not exists credito_reconocido numeric(12,2) not null default 0,
  add column if not exists credito_aplicado numeric(12,2) not null default 0,
  add column if not exists valor_nuevo numeric(12,2) not null default 0,
  add column if not exists reintegro_pendiente numeric(12,2) not null default 0,
  add column if not exists reintegro_realizado numeric(12,2) not null default 0,
  add column if not exists regimen text not null default 'comercial';

alter table public.operaciones_devolucion
  drop constraint if exists operaciones_regimen_ok;
alter table public.operaciones_devolucion
  add constraint operaciones_regimen_ok check (regimen in ('comercial', 'garantia'));

create or replace function public.repartir_centavos(p_total numeric, p_bases numeric[])
returns numeric[]
language plpgsql
immutable
set search_path = pg_catalog, public
as $$
declare
  v_total bigint := round(coalesce(p_total, 0) * 100);
  v_bases bigint[];
  v_base bigint := 0;
  v_pisos bigint[];
  v_i integer;
  v_faltan bigint;
  v_orden integer[];
begin
  if p_bases is null or array_length(p_bases, 1) is null then
    return '{}';
  end if;
  for v_i in 1..array_length(p_bases, 1) loop
    v_bases[v_i] := greatest(round(coalesce(p_bases[v_i], 0) * 100), 0);
    v_base := v_base + v_bases[v_i];
    v_pisos[v_i] := 0;
  end loop;
  if v_total <= 0 or v_base <= 0 then
    return v_pisos;
  end if;
  for v_i in 1..array_length(v_bases, 1) loop
    v_pisos[v_i] := (v_total * v_bases[v_i]) / v_base;
  end loop;
  v_faltan := v_total - (select coalesce(sum(x), 0) from unnest(v_pisos) x);
  select array_agg(i order by ((v_total * v_bases[i]) % v_base) desc, i)
    into v_orden
  from generate_subscripts(v_bases, 1) i;
  v_i := 1;
  while v_faltan > 0 and v_i <= array_length(v_orden, 1) loop
    v_pisos[v_orden[v_i]] := v_pisos[v_orden[v_i]] + 1;
    v_faltan := v_faltan - 1;
    v_i := v_i + 1;
  end loop;
  return v_pisos;
end $$;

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
  v_fila record;
  v_n integer := 0;
  v_total integer;
  v_bases numeric[] := '{}';
  v_ids uuid[] := '{}';
  v_piezas uuid[] := '{}';
  v_brutos numeric[] := '{}';
  v_condiciones text[] := '{}';
  v_cambios boolean[] := '{}';
  v_partes integer[];
  v_i integer;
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

  for v_fila in
    select i.id, i.pieza_id, (i.precio_venta_momento - i.descuento) as bruto,
           i.condicion_comercial, i.cambio_voluntario, i.valor_reconocido
    from public.venta_items i
    where i.venta_id = p_venta and i.tenant_id = v_tenant
    order by i.id
  loop
    if v_fila.valor_reconocido is not null then
      venta_item_id := v_fila.id;
      pieza_id := v_fila.pieza_id;
      neto := v_fila.valor_reconocido;
      condicion := v_fila.condicion_comercial;
      cambio_voluntario := v_fila.cambio_voluntario;
      return next;
    else
      v_n := v_n + 1;
      v_ids := v_ids || v_fila.id;
      v_piezas := v_piezas || v_fila.pieza_id;
      v_brutos := v_brutos || v_fila.bruto;
      v_bases := v_bases || v_fila.bruto;
      v_condiciones := v_condiciones || v_fila.condicion_comercial;
      v_cambios := v_cambios || v_fila.cambio_voluntario;
    end if;
  end loop;

  if v_n = 0 then
    return;
  end if;
  select coalesce(sum(x), 0) into v_base from unnest(v_bases) x;
  if v_base <= 0 then
    v_descuento := 0;
  end if;
  v_partes := public.repartir_centavos(v_descuento, v_bases);
  for v_i in 1..v_n loop
    venta_item_id := v_ids[v_i];
    pieza_id := v_piezas[v_i];
    neto := v_brutos[v_i] - (v_partes[v_i] / 100.0);
    condicion := v_condiciones[v_i];
    cambio_voluntario := v_cambios[v_i];
    return next;
  end loop;
end $$;

-- Completa el valor reconocido de las ventas que ya existían, sin cambiar importes cobrados.
alter table public.venta_items disable trigger trg_exigir_tenant_item;
alter table public.venta_items disable trigger trg_item_interno;
alter table public.ventas disable trigger trg_venta_inmutable;
alter table public.ventas disable trigger trg_venta_interna;
alter table public.ventas disable trigger trg_exigir_tenant_venta;
with bases as (
  select i.id, i.venta_id, (i.precio_venta_momento - i.descuento) as bruto, v.descuento
  from public.venta_items i
  join public.ventas v on v.id = i.venta_id
  where i.valor_reconocido is null
),
orden as (
  select b.*,
         row_number() over (partition by b.venta_id order by b.id) as n,
         count(*) over (partition by b.venta_id) as total,
         sum(b.bruto) over (partition by b.venta_id) as base
  from bases b
),
partes as (
  select o.id,
         case
           when o.base <= 0 then o.bruto
           else o.bruto - (
             public.repartir_centavos(
               o.descuento,
               array(select o2.bruto from orden o2 where o2.venta_id = o.venta_id order by o2.id)
             )
           )[o.n] / 100.0
         end as neto
  from orden o
)
update public.venta_items i
   set valor_reconocido = p.neto
  from partes p
 where i.id = p.id;

update public.ventas v
   set valor_reconocido = coalesce((
     select sum(i.valor_reconocido) from public.venta_items i where i.venta_id = v.id
   ), v.total)
 where v.valor_reconocido is null;
alter table public.venta_items enable trigger trg_exigir_tenant_item;
alter table public.venta_items enable trigger trg_item_interno;
alter table public.ventas enable trigger trg_venta_inmutable;
alter table public.ventas enable trigger trg_venta_interna;
alter table public.ventas enable trigger trg_exigir_tenant_venta;

create or replace function public.pagos_reconocidos(p_venta uuid)
returns table (medio public.medio_pago, importe numeric)
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_tenant uuid := public.current_tenant();
  v_op public.operaciones_devolucion%rowtype;
  v_prev record;
  v_pago record;
  v_bases numeric[] := '{}';
  v_medios public.medio_pago[] := '{}';
  v_partes integer[];
  v_i integer := 0;
  v_n integer;
begin
  if v_tenant is null then
    return;
  end if;
  select * into v_op
  from public.operaciones_devolucion
  where venta_nueva_id = p_venta and tenant_id = v_tenant and decision = 'aceptada'
  limit 1;

  if not found then
    for v_pago in
      select pg.medio, pg.importe
      from public.venta_pagos pg
      where pg.venta_id = p_venta and pg.tenant_id = v_tenant
      order by pg.medio, pg.id
    loop
      medio := v_pago.medio;
      importe := v_pago.importe;
      return next;
    end loop;
    return;
  end if;

  for v_prev in
    select p.medio, p.importe
    from public.pagos_reconocidos(v_op.venta_id) p
  loop
    v_i := v_i + 1;
    v_medios[v_i] := v_prev.medio;
    v_bases[v_i] := v_prev.importe;
  end loop;
  v_n := v_i;
  if v_n > 0 and v_op.credito_aplicado > 0 then
    v_partes := public.repartir_centavos(v_op.credito_aplicado, v_bases);
    for v_i in 1..v_n loop
      if v_partes[v_i] > 0 then
        medio := v_medios[v_i];
        importe := v_partes[v_i] / 100.0;
        return next;
      end if;
    end loop;
  end if;
  for v_pago in
    select pg.medio, pg.importe
    from public.venta_pagos pg
    where pg.venta_id = p_venta and pg.tenant_id = v_tenant
    order by pg.medio, pg.id
  loop
    medio := v_pago.medio;
    importe := v_pago.importe;
    return next;
  end loop;
end $$;
create or replace function public.distribucion_autorizada(p_venta uuid, p_importe numeric)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare
  v_bases numeric[] := '{}';
  v_medios text[] := '{}';
  v_partes integer[];
  v_i integer := 0;
  v_pago record;
  v_out jsonb := '[]'::jsonb;
begin
  for v_pago in select medio::text as medio, importe from public.pagos_reconocidos(p_venta)
  loop
    v_i := v_i + 1;
    v_medios[v_i] := v_pago.medio;
    v_bases[v_i] := v_pago.importe;
  end loop;
  if v_i = 0 or coalesce(p_importe, 0) <= 0 then
    return '[]'::jsonb;
  end if;
  v_partes := public.repartir_centavos(p_importe, v_bases);
  for v_i in 1..array_length(v_medios, 1) loop
    if v_partes[v_i] > 0 then
      v_out := v_out || jsonb_build_array(jsonb_build_object(
        'medio', v_medios[v_i],
        'importe', (v_partes[v_i] / 100.0)
      ));
    end if;
  end loop;
  return v_out;
end $$;

create or replace function public.misma_distribucion(p_recibida jsonb, p_autorizada jsonb)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog, public
as $$
declare
  v_a jsonb;
  v_b jsonb;
begin
  select coalesce(jsonb_object_agg(medio, importe), '{}'::jsonb) into v_a
  from (
    select elem->>'medio' as medio, sum(round((elem->>'importe')::numeric, 2)) as importe
    from jsonb_array_elements(coalesce(p_recibida, '[]'::jsonb)) elem
    group by elem->>'medio'
  ) s;
  select coalesce(jsonb_object_agg(medio, importe), '{}'::jsonb) into v_b
  from (
    select elem->>'medio' as medio, sum(round((elem->>'importe')::numeric, 2)) as importe
    from jsonb_array_elements(coalesce(p_autorizada, '[]'::jsonb)) elem
    group by elem->>'medio'
  ) s;
  return v_a = v_b;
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
  v_valor_devuelto numeric(12,2) := 0;
  v_credito_reconocido numeric(12,2) := 0;
  v_credito_aplicado numeric(12,2) := 0;
  v_valor_nuevo numeric(12,2) := 0;
  v_cobrado numeric(12,2) := 0;
  v_reintegro_total numeric(12,2) := 0;
  v_ya numeric(12,2) := 0;
  v_reconocido_venta numeric(12,2) := 0;
  v_reintegro jsonb;
  v_suma numeric(12,2) := 0;
  v_medio public.medio_pago;
  v_importe numeric(12,2);
  v_estado text;
  v_sesion uuid;
  v_esperado numeric(12,2);
  v_mov uuid;
  v_entrega jsonb;
  v_nueva uuid;
  v_ids uuid[] := '{}';
  v_destino text;
  v_foto jsonb;
  v_autorizada jsonb;
  v_excepcion boolean := false;
  v_motivo_excepcion text;
  v_pendiente numeric(12,2) := 0;
  v_realizado numeric(12,2) := 0;
  v_regimen text;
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
    v_valor_devuelto := v_valor_devuelto + v_credito.neto;
  end loop;

  v_regimen := case when p_motivo = 'defecto' then 'garantia' else 'comercial' end;

  if p_decision = 'rechazada' then
    if coalesce(jsonb_array_length(coalesce(p_reintegros, '[]'::jsonb)), 0) > 0 then
      raise exception 'Un reclamo rechazado no tiene reintegro';
    end if;
    if coalesce(jsonb_array_length(coalesce(p_entregas, '[]'::jsonb)), 0) > 0 then
      raise exception 'Un reclamo rechazado no entrega otra prenda';
    end if;
  else
    v_credito_reconocido := v_valor_devuelto;
    if p_tipo = 'cambio' then
      if jsonb_typeof(p_entregas) is distinct from 'array' or jsonb_array_length(p_entregas) = 0 then
        raise exception 'El cambio necesita la prenda que se entrega';
      end if;
      select id into v_sesion
      from public.sesiones_caja
      where tenant_id = v_tenant and estado = 'abierta'
      for update;
      if v_sesion is null then
        raise exception 'Abrí la caja antes de registrar la entrega';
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
        v_valor_nuevo := v_valor_nuevo + case
          when v_pieza.estado = 'en_oferta' and v_pieza.precio_oferta is not null and v_pieza.precio_oferta > 0 then v_pieza.precio_oferta
          else v_pieza.precio_venta
        end;
      end loop;
      v_credito_aplicado := least(v_credito_reconocido, v_valor_nuevo);
      if v_valor_nuevo > v_credito_reconocido then
        v_cobrado := v_valor_nuevo - v_credito_reconocido;
        v_reintegro_total := 0;
      else
        v_cobrado := 0;
        v_reintegro_total := v_credito_reconocido - v_valor_nuevo;
      end if;
    else
      v_reintegro_total := v_credito_reconocido;
      v_cobrado := 0;
    end if;
  end if;

  select coalesce(sum(i.valor_reconocido), v_venta.total) into v_reconocido_venta
  from public.venta_items i
  where i.venta_id = p_venta;
  select coalesce(sum(o.reintegro_pendiente + o.reintegro_realizado), 0) into v_ya
  from public.operaciones_devolucion o
  where o.venta_id = p_venta and o.decision = 'aceptada';
  if p_decision = 'aceptada' and v_ya + v_reintegro_total > v_reconocido_venta then
    raise exception 'El reintegro supera el valor reconocido de la venta';
  end if;

  if v_reintegro_total > 0 then
    v_autorizada := public.distribucion_autorizada(p_venta, v_reintegro_total);
    if jsonb_typeof(p_reintegros) is distinct from 'array' or jsonb_array_length(p_reintegros) = 0 then
      raise exception 'Indicá cómo se reintegra';
    end if;
    if jsonb_array_length(v_autorizada) = 0 then
      raise exception 'No hay un medio de pago histórico para repartir el reintegro';
    end if;
    v_excepcion := not public.misma_distribucion(p_reintegros, v_autorizada);
    if v_excepcion and v_rol is distinct from 'dueno' then
      raise exception 'Solo el dueño puede cambiar la distribución del reintegro';
    end if;
    v_suma := 0;
    for v_reintegro in select value from jsonb_array_elements(p_reintegros)
    loop
      if coalesce(v_reintegro->>'medio', '') not in ('efectivo', 'debito', 'credito', 'transferencia', 'billetera_virtual') then
        raise exception 'El medio de reintegro no es válido';
      end if;
      v_importe := round((v_reintegro->>'importe')::numeric, 2);
      if v_importe is null or v_importe <= 0 then
        raise exception 'El importe del reintegro no es válido';
      end if;
      if v_excepcion then
        v_motivo_excepcion := btrim(coalesce(v_reintegro->>'motivoExcepcion', ''));
        if char_length(v_motivo_excepcion) < 3 then
          raise exception 'La excepción del reintegro necesita un motivo';
        end if;
      end if;
      v_suma := v_suma + v_importe;
    end loop;
    if v_suma is distinct from v_reintegro_total then
      raise exception 'Los reintegros no coinciden con el importe a devolver';
    end if;
  elsif v_cobrado = 0 and coalesce(jsonb_array_length(coalesce(p_reintegros, '[]'::jsonb)), 0) > 0 then
    raise exception 'Esta operación no tiene reintegro';
  end if;

  if v_cobrado > 0 then
    if jsonb_typeof(p_reintegros) is distinct from 'array' or jsonb_array_length(p_reintegros) = 0 then
      raise exception 'Indicá cómo se cobra la diferencia';
    end if;
    select coalesce(sum(round((pago->>'importe')::numeric, 2)), 0) into v_suma
    from jsonb_array_elements(p_reintegros) pago;
    if v_suma is distinct from v_cobrado then
      raise exception 'El cobro no coincide con la diferencia';
    end if;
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
    usuario_id, credito, cobrado, reintegrado, comprobante_numero,
    valor_devuelto, credito_reconocido, credito_aplicado, valor_nuevo,
    reintegro_pendiente, reintegro_realizado, regimen, sesion_id
  ) values (
    v_tenant, p_venta, p_clave, p_tipo, p_motivo::public.motivo_devolucion, p_decision,
    btrim(p_fundamento), nullif(btrim(coalesce(p_observaciones, '')), ''),
    v_usuario, v_credito_reconocido, v_cobrado, 0, v_numero_txt,
    v_valor_devuelto, v_credito_reconocido, v_credito_aplicado, v_valor_nuevo,
    0, 0, v_regimen, v_sesion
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
      p_decision = 'aceptada' and v_destino = 'en_stock',
      v_usuario, v_operacion, v_credito.venta_item_id,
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

    insert into public.ventas (
      tenant_id, vendedor_id, turno, subtotal, recargo, descuento, total,
      medio_pago, pago_combinado, comprobante_tipo, comprobante_numero,
      estado, offline_id, sesion_id, credito_canje, valor_reconocido
    ) values (
      v_tenant, v_usuario,
      case when extract(hour from (now() at time zone public.zona_comercio())) < 14 then 'manana'::public.turno else 'tarde'::public.turno end,
      v_valor_nuevo, 0, 0, v_cobrado,
      coalesce((p_reintegros->0->>'medio')::public.medio_pago, 'efectivo'),
      coalesce(jsonb_array_length(p_reintegros), 0) > 1,
      'interno', lpad(v_numero::text, 6, '0'),
      'confirmada', p_clave, v_sesion, v_credito_aplicado, v_valor_nuevo
    ) returning id into v_nueva;

    for v_entrega in select value from jsonb_array_elements(p_entregas)
    loop
      select * into v_pieza from public.piezas where id = (v_entrega->>'piezaId')::uuid and tenant_id = v_tenant for update;
      v_importe := case
        when v_pieza.estado = 'en_oferta' and v_pieza.precio_oferta is not null then v_pieza.precio_oferta
        else v_pieza.precio_venta
      end;
      insert into public.venta_items (
        venta_id, tenant_id, pieza_id, precio_venta_momento, precio_compra_momento, descuento, valor_reconocido
      ) values (
        v_nueva, v_tenant, v_pieza.id, v_importe, v_pieza.precio_compra, 0, v_importe
      );
      insert into public.movimientos_stock (tenant_id, pieza_id, usuario_id, tipo, cantidad, motivo, clave)
      values (v_tenant, v_pieza.id, v_usuario, 'ajuste', -1, 'cambio', v_nueva::text || ':' || v_pieza.id::text);
    end loop;

    if v_cobrado > 0 then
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
      end loop;
    end if;

    update public.operaciones_devolucion set venta_nueva_id = v_nueva where id = v_operacion;
  end if;

  if v_reintegro_total > 0 then
    for v_reintegro in select value from jsonb_array_elements(p_reintegros)
    loop
      v_medio := (v_reintegro->>'medio')::public.medio_pago;
      v_importe := round((v_reintegro->>'importe')::numeric, 2);
      v_estado := coalesce(v_reintegro->>'estado', case when v_medio = 'efectivo' then 'realizado' else 'pendiente' end);
      if v_estado not in ('registrado', 'pendiente', 'realizado') then
        raise exception 'El estado del reintegro no es válido';
      end if;
      if v_medio <> 'efectivo' then
        v_estado := 'pendiente';
      end if;
      v_mov := null;
      if v_medio = 'efectivo' and v_estado = 'realizado' then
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
        v_realizado := v_realizado + v_importe;
      else
        v_pendiente := v_pendiente + v_importe;
      end if;
      insert into public.reintegros_devolucion (
        tenant_id, operacion_id, medio, importe, estado, sugerido, motivo_excepcion,
        responsable_id, movimiento_id, realizado_en
      ) values (
        v_tenant, v_operacion, v_medio, v_importe, v_estado,
        not v_excepcion,
        case when v_excepcion then v_motivo_excepcion else null end,
        v_usuario, v_mov,
        case when v_estado = 'realizado' then now() else null end
      );
    end loop;
  end if;

  update public.operaciones_devolucion
     set reintegro_pendiente = v_pendiente,
         reintegro_realizado = v_realizado,
         reintegrado = v_realizado,
         sesion_id = coalesce(v_sesion, sesion_id)
   where id = v_operacion;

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
    v_tenant, v_usuario,
    case when v_excepcion then 'reintegro_excepcion' else 'devolucion_confirmada' end,
    'operaciones_devolucion', v_operacion,
    jsonb_build_object(
      'venta', p_venta, 'tipo', p_tipo, 'decision', p_decision,
      'valorDevuelto', v_valor_devuelto, 'creditoReconocido', v_credito_reconocido,
      'creditoAplicado', v_credito_aplicado, 'valorNuevo', v_valor_nuevo,
      'cobrado', v_cobrado, 'reintegroPendiente', v_pendiente, 'reintegroRealizado', v_realizado,
      'responsable', v_usuario, 'excepcion', v_excepcion
    )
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

  update public.operaciones_devolucion o
     set reintegro_pendiente = coalesce((
           select sum(r.importe) from public.reintegros_devolucion r
           where r.operacion_id = o.id and r.estado <> 'realizado'
         ), 0),
         reintegro_realizado = coalesce((
           select sum(r.importe) from public.reintegros_devolucion r
           where r.operacion_id = o.id and r.estado = 'realizado'
         ), 0),
         reintegrado = coalesce((
           select sum(r.importe) from public.reintegros_devolucion r
           where r.operacion_id = o.id and r.estado = 'realizado'
         ), 0)
   where o.id = v_fila.operacion_id;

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
    'regimen', v_op.regimen,
    'valorDevuelto', v_op.valor_devuelto,
    'creditoReconocido', v_op.credito_reconocido,
    'creditoAplicado', v_op.credito_aplicado,
    'valorNuevo', v_op.valor_nuevo,
    'credito', v_op.credito_reconocido,
    'cobrado', v_op.cobrado,
    'reintegroPendiente', v_op.reintegro_pendiente,
    'reintegroRealizado', v_op.reintegro_realizado,
    'reintegrado', v_op.reintegro_realizado,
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
        'reingresa', d.reingresa_a_stock,
        'neto', d.importe_neto,
        'condicion', d.condicion_comercial
      ) order by p.codigo)
      from public.devoluciones d
      join public.piezas p on p.id = d.pieza_id
      where d.operacion_id = v_op.id
    ), '[]'::jsonb),
    'entregas', coalesce((
      select jsonb_agg(jsonb_build_object(
        'piezaId', i.pieza_id, 'codigo', p.codigo, 'nombre', p.nombre_generico,
        'precio', i.precio_venta_momento, 'valorReconocido', i.valor_reconocido
      ) order by p.codigo)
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
    'creditoCanje', v_venta.credito_canje,
    'valorReconocido', coalesce(v_venta.valor_reconocido, v_venta.total),
    'total', v_venta.total,
    'pagos', coalesce((
      select jsonb_agg(jsonb_build_object('medio', p.medio, 'importe', p.importe) order by p.medio)
      from public.pagos_reconocidos(v_venta.id) p
    ), '[]'::jsonb),
    'reintegrado', coalesce((
      select sum(o.reintegro_realizado) from public.operaciones_devolucion o
      where o.venta_id = v_venta.id and o.decision = 'aceptada'
    ), 0),
    'reintegroPendiente', coalesce((
      select sum(o.reintegro_pendiente) from public.operaciones_devolucion o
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

create or replace function public.retirar_prueba_devolucion(p_nombre text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  raise exception 'La limpieza de pruebas no corre sobre el laboratorio del comercio';
end $$;

revoke all on function public.retirar_prueba_devolucion(text) from public, anon, authenticated, service_role;
revoke all on function public.repartir_centavos(numeric, numeric[]) from public, anon;
revoke all on function public.pagos_reconocidos(uuid) from public, anon;
revoke all on function public.distribucion_autorizada(uuid, numeric) from public, anon;
revoke all on function public.misma_distribucion(jsonb, jsonb) from public, anon;
grant execute on function public.pagos_reconocidos(uuid) to authenticated;
grant execute on function public.distribucion_autorizada(uuid, numeric) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('0020', 'devoluciones_auditoria')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
