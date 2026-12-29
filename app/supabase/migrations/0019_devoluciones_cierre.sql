-- Cierre de devoluciones: la confirmación se bloquea antes de mirar la clave,
-- y el laboratorio puede retirar solo las piezas de prueba.
-- No modifica ventas ni cajas del comercio.

create or replace function public.exigir_operacion_interna()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'DELETE' then
    if current_setting('app.laboratorio_limpieza', true) is distinct from 'si' then
      raise exception 'Esa operación no se elimina';
    end if;
    return old;
  end if;
  if current_setting('app.venta_interna', true) is distinct from 'si' then
    raise exception 'Esa operación se registra desde la caja';
  end if;
  return new;
end $$;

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

revoke all on function public.retirar_prueba_devolucion(text) from public, anon, authenticated;
grant execute on function public.retirar_prueba_devolucion(text) to service_role;

insert into supabase_migrations.schema_migrations (version, name)
values ('0019', 'devoluciones_cierre')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
