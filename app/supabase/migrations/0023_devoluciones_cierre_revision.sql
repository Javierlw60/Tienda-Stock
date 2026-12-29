-- Revisión del cierre técnico.
-- Completa la reconstrucción histórica, el reparto canónico y el bloqueo del reintegro.

create or replace function public.distribucion_desde_medios(p_total numeric, p_medios text[], p_bases numeric[])
returns jsonb
language plpgsql
immutable
set search_path = pg_catalog, public
as $$
declare
  v_agrupados jsonb := '{}'::jsonb;
  v_medios text[] := '{}';
  v_bases numeric[] := '{}';
  v_partes bigint[];
  v_i integer := 0;
  v_medio text;
  v_out jsonb := '[]'::jsonb;
begin
  if p_medios is null or p_bases is null or array_length(p_medios, 1) is distinct from array_length(p_bases, 1) then
    raise exception 'El reparto necesita un medio por cada importe';
  end if;
  for v_i in 1..array_length(p_medios, 1) loop
    v_medio := p_medios[v_i];
    v_agrupados := jsonb_set(
      v_agrupados,
      array[v_medio],
      to_jsonb(coalesce((v_agrupados->>v_medio)::numeric, 0) + coalesce(p_bases[v_i], 0))
    );
  end loop;
  v_i := 0;
  for v_medio in select k from jsonb_object_keys(v_agrupados) as k order by k
  loop
    v_i := v_i + 1;
    v_medios[v_i] := v_medio;
    v_bases[v_i] := (v_agrupados->>v_medio)::numeric;
  end loop;
  if v_i = 0 then
    return '[]'::jsonb;
  end if;
  v_partes := public.repartir_medios(p_total, v_medios, v_bases);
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
  v_medios text[] := '{}';
  v_partes bigint[];
  v_i integer := 0;
begin
  if v_tenant is null then
    return;
  end if;
  select * into v_op
  from public.operaciones_devolucion
  where venta_nueva_id = p_venta and tenant_id = v_tenant and decision = 'aceptada'
  limit 1;

  if found and v_op.credito_aplicado > 0 then
    for v_prev in
      select p.medio::text as medio, sum(p.importe) as importe
      from public.pagos_reconocidos(v_op.venta_id) p
      group by p.medio
      order by p.medio::text
    loop
      v_i := v_i + 1;
      v_medios[v_i] := v_prev.medio;
      v_bases[v_i] := v_prev.importe;
    end loop;
    if v_i > 0 then
      v_partes := public.repartir_medios(v_op.credito_aplicado, v_medios, v_bases);
      for v_i in 1..array_length(v_medios, 1) loop
        if v_partes[v_i] > 0 then
          medio := v_medios[v_i]::public.medio_pago;
          importe := v_partes[v_i] / 100.0;
          return next;
        end if;
      end loop;
    end if;
  elsif not found then
    for v_pago in
      select pg.medio, sum(pg.importe) as importe
      from public.venta_pagos pg
      where pg.venta_id = p_venta and pg.tenant_id = v_tenant
      group by pg.medio
      order by pg.medio::text
    loop
      medio := v_pago.medio;
      importe := v_pago.importe;
      return next;
    end loop;
    return;
  end if;

  for v_pago in
    select pg.medio, sum(pg.importe) as importe
    from public.venta_pagos pg
    where pg.venta_id = p_venta and pg.tenant_id = v_tenant
    group by pg.medio
    order by pg.medio::text
  loop
    medio := v_pago.medio;
    importe := v_pago.importe;
    return next;
  end loop;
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
  v_operacion uuid;
  v_bloqueada uuid;
  v_fila public.reintegros_devolucion%rowtype;
  v_sesion uuid;
  v_esperado numeric(12,2);
  v_mov uuid;
begin
  if v_usuario is null then
    raise exception 'Tenés que iniciar sesión';
  end if;
  select tenant_id into v_tenant from public.users where id = v_usuario and activo;
  select operacion_id into v_operacion
  from public.reintegros_devolucion
  where id = p_reintegro and tenant_id = v_tenant;
  if v_operacion is null then
    raise exception 'El reintegro no pertenece a esta tienda';
  end if;

  select id into v_bloqueada
  from public.operaciones_devolucion
  where id = v_operacion and tenant_id = v_tenant
  for update;
  if v_bloqueada is null then
    raise exception 'La operación del reintegro no pertenece a esta tienda';
  end if;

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
   where id = v_fila.id
     and estado <> 'realizado';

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

create or replace function public.reconstruir_devoluciones_historicas()
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_op public.operaciones_devolucion%rowtype;
  v_valor_devuelto numeric(12,2);
  v_valor_nuevo numeric(12,2);
  v_credito_aplicado numeric(12,2);
  v_reintegro numeric(12,2);
  v_cobrado numeric(12,2);
  v_pendiente numeric(12,2);
  v_realizado numeric(12,2);
  v_filas integer;
  v_nulas integer;
  v_motivo text;
  v_venta public.ventas%rowtype;
  v_reconocido numeric(12,2);
begin
  perform set_config('app.devolucion_interna', 'si', true);
  perform set_config('app.venta_interna', 'si', true);

  for v_op in
    select *
    from public.operaciones_devolucion
    where valor_devuelto = 0
      and credito_reconocido = 0
      and credito_aplicado = 0
      and valor_nuevo = 0
      and reintegro_pendiente = 0
      and reintegro_realizado = 0
    order by created_at, id
  loop
    v_motivo := null;
    v_valor_nuevo := 0;
    v_credito_aplicado := 0;
    v_cobrado := 0;
    v_reintegro := 0;
    v_pendiente := 0;
    v_realizado := 0;
    select count(*), count(*) filter (where importe_neto is null), coalesce(sum(importe_neto), 0)
      into v_filas, v_nulas, v_valor_devuelto
    from public.devoluciones
    where operacion_id = v_op.id;

    if v_filas = 0 or v_nulas > 0 then
      v_motivo := 'Faltan importes históricos de las unidades';
    elsif v_op.decision = 'rechazada' then
      update public.operaciones_devolucion
         set valor_devuelto = v_valor_devuelto,
             credito_reconocido = 0,
             credito_aplicado = 0,
             valor_nuevo = 0,
             reintegro_pendiente = 0,
             reintegro_realizado = 0,
             reintegrado = 0,
             regimen = case when v_op.motivo = 'defecto' then 'garantia' else 'comercial' end
       where id = v_op.id;
      continue;
    elsif v_op.tipo = 'devolucion' then
      v_reintegro := v_valor_devuelto;
    elsif v_op.tipo = 'cambio' then
      if v_op.venta_nueva_id is null then
        v_motivo := 'El canje no tiene la venta vinculada';
      else
        select * into v_venta from public.ventas where id = v_op.venta_nueva_id;
        if not found then
          v_motivo := 'No está la venta vinculada del canje';
        else
          select coalesce(sum(precio_venta_momento - descuento), 0) into v_valor_nuevo
          from public.venta_items where venta_id = v_venta.id;
          v_credito_aplicado := least(v_valor_devuelto, v_valor_nuevo);
          v_cobrado := greatest(v_valor_nuevo - v_valor_devuelto, 0);
          v_reintegro := greatest(v_valor_devuelto - v_valor_nuevo, 0);
          if v_venta.total is distinct from v_cobrado then
            v_motivo := 'El cobro histórico del canje no coincide con la diferencia';
          elsif v_venta.descuento not in (0, v_credito_aplicado) then
            v_motivo := 'El descuento histórico del canje no coincide con el crédito aplicado';
          end if;
        end if;
      end if;
    else
      v_motivo := 'El tipo de operación no se puede reconstruir';
    end if;

    if v_motivo is null and v_op.tipo = 'devolucion' and v_op.cobrado <> 0 then
      v_motivo := 'La devolución histórica tiene un cobro que no se puede explicar';
    end if;

    if v_motivo is null then
      select coalesce(sum(importe) filter (where estado <> 'realizado'), 0),
             coalesce(sum(importe) filter (where estado = 'realizado'), 0)
        into v_pendiente, v_realizado
      from public.reintegros_devolucion
      where operacion_id = v_op.id;
      if v_op.decision = 'aceptada' and v_pendiente + v_realizado is distinct from v_reintegro then
        v_motivo := 'Los reintegros históricos no coinciden con el importe reconstruido';
      end if;
    end if;

    if v_motivo is not null then
      insert into public.devoluciones_revision (operacion_id, motivo)
      values (v_op.id, v_motivo)
      on conflict (operacion_id) do update set motivo = excluded.motivo;
      continue;
    end if;

    update public.operaciones_devolucion
       set valor_devuelto = v_valor_devuelto,
           credito_reconocido = v_valor_devuelto,
           credito_aplicado = v_credito_aplicado,
           valor_nuevo = v_valor_nuevo,
           cobrado = v_cobrado,
           reintegro_pendiente = v_pendiente,
           reintegro_realizado = v_realizado,
           reintegrado = v_realizado,
           credito = v_valor_devuelto,
           regimen = case when v_op.motivo = 'defecto' then 'garantia' else 'comercial' end
     where id = v_op.id;
  end loop;

  for v_op in
    select *
    from public.operaciones_devolucion
    where tipo = 'cambio'
      and decision = 'aceptada'
      and venta_nueva_id is not null
      and not exists (
        select 1 from public.devoluciones_revision r where r.operacion_id = operaciones_devolucion.id
      )
    order by created_at, id
  loop
    select * into v_venta from public.ventas where id = v_op.venta_nueva_id;
    if not found then
      insert into public.devoluciones_revision (operacion_id, motivo)
      values (v_op.id, 'No está la venta vinculada del canje')
      on conflict (operacion_id) do update set motivo = excluded.motivo;
      continue;
    end if;
    if v_venta.total is distinct from v_op.cobrado
       or v_venta.descuento not in (0, v_op.credito_aplicado) then
      insert into public.devoluciones_revision (operacion_id, motivo)
      values (v_op.id, 'La venta vinculada no coincide con el crédito reconstruido')
      on conflict (operacion_id) do update set motivo = excluded.motivo;
      continue;
    end if;
    select coalesce(sum(precio_venta_momento - descuento), 0) into v_reconocido
    from public.venta_items where venta_id = v_venta.id;
    if v_reconocido is distinct from v_op.valor_nuevo then
      insert into public.devoluciones_revision (operacion_id, motivo)
      values (v_op.id, 'El valor de la prenda entregada no coincide con la operación')
      on conflict (operacion_id) do update set motivo = excluded.motivo;
      continue;
    end if;
    update public.ventas
       set descuento = 0,
           credito_canje = v_op.credito_aplicado,
           valor_reconocido = v_op.valor_nuevo
     where id = v_venta.id;
    update public.venta_items
       set valor_reconocido = precio_venta_momento - descuento
     where venta_id = v_venta.id;
  end loop;
end $$;

alter table public.ventas disable trigger trg_venta_inmutable;
alter table public.ventas disable trigger trg_venta_interna;
alter table public.ventas disable trigger trg_exigir_tenant_venta;
alter table public.venta_items disable trigger trg_exigir_tenant_item;
alter table public.venta_items disable trigger trg_item_interno;
alter table public.operaciones_devolucion disable trigger trg_operacion_devolucion_interna;

select public.reconstruir_devoluciones_historicas();

alter table public.operaciones_devolucion enable trigger trg_operacion_devolucion_interna;
alter table public.venta_items enable trigger trg_item_interno;
alter table public.venta_items enable trigger trg_exigir_tenant_item;
alter table public.ventas enable trigger trg_exigir_tenant_venta;
alter table public.ventas enable trigger trg_venta_interna;
alter table public.ventas enable trigger trg_venta_inmutable;

revoke all on function public.distribucion_desde_medios(numeric, text[], numeric[]) from public, anon, authenticated;
revoke all on function public.reconstruir_devoluciones_historicas() from public, anon, authenticated;
revoke all on function public.pagos_reconocidos(uuid) from public, anon;
grant execute on function public.pagos_reconocidos(uuid) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('0023', 'devoluciones_cierre_revision')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
