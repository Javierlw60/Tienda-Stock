-- Prueba esencial de caja y ventas. Revierte todo al final.
begin;

do $prueba$
declare
  v_elena uuid;
  v_nora uuid;
  v_bruno uuid;
  v_tenant uuid;
  v_uno uuid;
  v_dos uuid;
  v_modelo uuid;
  v_precio numeric;
  v_precio_dos numeric;
  v_total numeric;
  v_clave uuid := gen_random_uuid();
  v_res jsonb;
  v_estado text;
  v_antes integer;
  v_despues integer;
  v_esperado numeric;
  v_mensaje text;
begin
  select id into v_elena from auth.users where email = 'elena.alfa@tienda-stock.test';
  select id into v_nora from auth.users where email = 'nora.alfa@tienda-stock.test';
  select id into v_bruno from auth.users where email = 'bruno.beta@tienda-stock.test';
  select tenant_id into v_tenant from public.users where id = v_elena;
  perform set_config('request.jwt.claim.sub', v_elena::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_elena)::text, true);

  insert into public.piezas (tenant_id, nombre_generico, categoria, talle, color, precio_compra, precio_venta)
  values (v_tenant, 'Prueba caja uno', 'remera', 'M', 'blanco', 1000, 1)
  returning id into v_uno;
  insert into public.piezas (tenant_id, nombre_generico, categoria, talle, color, precio_compra, precio_venta)
  values (v_tenant, 'Prueba caja dos', 'remera', 'S', 'negro', 1500, 1)
  returning id into v_dos;
  select precio_venta, modelo_id into v_precio, v_modelo from public.piezas where id = v_uno;
  update public.modelos
     set estado_publicacion = 'listo', oculto = false
   where id = v_modelo and tenant_id = v_tenant;

  select count(*) into v_antes
  from jsonb_array_elements(public.vidriera_catalogo('tienda-alfa')->'productos') elem
  where elem->>'nombre' = 'Prueba caja uno';
  if v_antes <> 1 then
    raise exception 'La prenda de prueba no entró a la vidriera (%).', v_antes;
  end if;

  perform public.abrir_caja(10000, 'Prueba reversible');

  perform set_config('request.jwt.claim.sub', v_nora::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_nora)::text, true);
  begin
    perform public.confirmar_venta(
      gen_random_uuid(),
      jsonb_build_array(jsonb_build_object('piezaId', v_uno, 'tipo', 'importe', 'valor', '10.00')),
      'ninguno', 0,
      jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', (v_precio - 10)::text, 'recibido', (v_precio - 10)::text))
    );
    raise exception 'Nora aplicó un descuento sin autorización';
  exception when others then
    get stacked diagnostics v_mensaje = message_text;
    if v_mensaje not like '%autorizado%' then
      raise exception 'Rechazo inesperado de Nora: %', v_mensaje;
    end if;
  end;
  if (select estado from public.piezas where id = v_uno) <> 'en_stock' then
    raise exception 'El rechazo de Nora alteró el stock';
  end if;

  perform set_config('request.jwt.claim.sub', v_bruno::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_bruno)::text, true);
  perform public.abrir_caja(0, 'Caja de Beta, reversible');
  begin
    perform public.confirmar_venta(
      gen_random_uuid(),
      jsonb_build_array(jsonb_build_object('piezaId', v_uno, 'tipo', 'ninguno', 'valor', '0')),
      'ninguno', 0,
      jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', v_precio::text, 'recibido', v_precio::text))
    );
    raise exception 'Bruno vendió una prenda de Alfa';
  exception when others then
    get stacked diagnostics v_mensaje = message_text;
    if v_mensaje not like '%disponibles%' then
      raise exception 'Aislamiento inesperado: %', v_mensaje;
    end if;
  end;

  perform set_config('request.jwt.claim.sub', v_elena::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_elena)::text, true);

  begin
    perform public.confirmar_venta(
      gen_random_uuid(),
      jsonb_build_array(jsonb_build_object('piezaId', v_dos, 'tipo', 'ninguno', 'valor', '0')),
      'ninguno', 0,
      jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '1.00', 'recibido', '1.00'))
    );
    raise exception 'Una venta con el total mal cobrado quedó confirmada';
  exception when others then
    get stacked diagnostics v_mensaje = message_text;
    if v_mensaje not like '%coinciden%' then
      raise exception 'La reversión no explicó el error: %', v_mensaje;
    end if;
  end;
  if (select estado from public.piezas where id = v_dos) <> 'en_stock' then
    raise exception 'El cobro inválido descontó stock';
  end if;

  select precio_venta into v_precio_dos from public.piezas where id = v_dos;
  v_total := v_precio + v_precio_dos - round(v_precio_dos * 10 / 100, 2) - 100;
  v_res := public.confirmar_venta(
    v_clave,
    jsonb_build_array(
      jsonb_build_object('piezaId', v_uno, 'tipo', 'ninguno', 'valor', '0'),
      jsonb_build_object('piezaId', v_dos, 'tipo', 'porcentaje', 'valor', '10.00')
    ),
    'importe', 100,
    jsonb_build_array(
      jsonb_build_object('medio', 'efectivo', 'importe', '100.00', 'recibido', '150.00'),
      jsonb_build_object('medio', 'transferencia', 'importe', (v_total - 100)::text)
    )
  );
  if v_res->>'reusada' <> 'false' then
    raise exception 'La primera confirmación figuró como repetida';
  end if;
  if (select count(*) from public.ventas where offline_id = v_clave) <> 1 then
    raise exception 'La venta no quedó registrada una sola vez';
  end if;
  if (select vuelto from public.venta_pagos where venta_id = (v_res->>'id')::uuid and medio = 'efectivo') <> 50 then
    raise exception 'El vuelto no quedó en 50';
  end if;
  if (select estado from public.piezas where id = v_uno) <> 'vendido'
     or (select estado from public.piezas where id = v_dos) <> 'vendido' then
    raise exception 'Las prendas vendidas no cambiaron de estado';
  end if;
  if (select count(*) from public.movimientos_stock where clave like (v_res->>'id') || ':%') <> 2 then
    raise exception 'Faltan los movimientos de stock';
  end if;

  v_res := public.confirmar_venta(v_clave, '[]'::jsonb, 'ninguno', 0, '[]'::jsonb);
  if v_res->>'reusada' <> 'true' then
    raise exception 'La misma clave no reutilizó la venta';
  end if;
  if (select count(*) from public.ventas where offline_id = v_clave) <> 1 then
    raise exception 'La repetición duplicó la venta';
  end if;

  begin
    perform public.confirmar_venta(
      gen_random_uuid(),
      jsonb_build_array(jsonb_build_object('piezaId', v_uno, 'tipo', 'ninguno', 'valor', '0')),
      'ninguno', 0,
      jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', v_precio::text, 'recibido', v_precio::text))
    );
    raise exception 'La misma unidad se vendió dos veces';
  exception when others then
    get stacked diagnostics v_mensaje = message_text;
    if v_mensaje not like '%disponibles%' then
      raise exception 'La segunda venta falló por otro motivo: %', v_mensaje;
    end if;
  end;

  select elem->>'estado' into v_estado
  from jsonb_array_elements(public.vidriera_catalogo('tienda-alfa')->'productos') elem
  where elem->>'nombre' = 'Prueba caja uno';
  if v_estado is distinct from 'agotado' then
    raise exception 'La vidriera no mostró la prenda agotada (%).', coalesce(v_estado, 'ausente');
  end if;

  select public.efectivo_esperado(s.id) into v_esperado
  from public.sesiones_caja s
  where s.tenant_id = v_tenant and s.estado = 'abierta';
  if v_esperado <> 10100 then
    raise exception 'El efectivo esperado no es 10100 (%).', v_esperado;
  end if;

  perform public.movimiento_caja('ingreso', 200, 'Cambio de prueba');
  perform public.movimiento_caja('egreso', 50, 'Gastos de prueba');
  v_res := public.cerrar_caja(10250, 'Arqueo de prueba');
  if (v_res->>'diferencia')::numeric <> 0 then
    raise exception 'El arqueo no cerró en cero (%).', v_res->>'diferencia';
  end if;
  if exists (select 1 from public.sesiones_caja where tenant_id = v_tenant and estado = 'abierta') then
    raise exception 'La caja siguió abierta';
  end if;

  raise notice 'Prueba de ventas y caja correcta';
end $prueba$;

rollback;
