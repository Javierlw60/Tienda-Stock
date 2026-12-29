-- Pruebas de devoluciones en la base aislada. No usa Tienda Alfa ni Tienda Beta.

do $$
declare
  v_dueno uuid := '11111111-1111-4111-8111-111111111111';
  v_empleado uuid := '22222222-2222-4222-8222-222222222222';
  v_otro uuid := '33333333-3333-4333-8333-333333333333';
  v_tenant uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  v_beta uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  v_pieza uuid;
  v_pieza2 uuid;
  v_pieza3 uuid;
  v_venta uuid;
  v_venta2 uuid;
  v_op jsonb;
  v_op2 jsonb;
  v_item jsonb;
  v_neto numeric;
  v_estado text;
  v_desc numeric;
  v_total numeric;
  v_valor numeric;
  v_credito numeric;
  v_aplicado numeric;
  v_cobrado numeric;
  v_pendiente numeric;
  v_realizado numeric;
  v_sesion uuid;
  v_cierre numeric;
  v_reintegro uuid;
  v_movs integer;
  v_fallo boolean;
  v_partes bigint[];
  v_ops integer;
  v_devs integer;
  v_stocks integer;
  v_cajas integer;
  v_reints integer;
  v_ventas integer;
  v_audits integer;
  v_pieza_estado public.estado_pieza;
  v_venta_total numeric;
begin
  insert into auth.users (id) values (v_dueno), (v_empleado), (v_otro);
  insert into public.tenants (id, nombre_local) values (v_tenant, 'Prueba aislada'), (v_beta, 'Prueba aislada beta');
  insert into public.tenant_config (tenant_id) values (v_tenant), (v_beta);
  insert into public.users (id, tenant_id, email, nombre, apellido, rol) values
    (v_dueno, v_tenant, 'dueno.prueba@local', 'Dueña', 'Prueba', 'dueno'),
    (v_empleado, v_tenant, 'empleada.prueba@local', 'Empleada', 'Prueba', 'empleado'),
    (v_otro, v_beta, 'otro.prueba@local', 'Otro', 'Prueba', 'dueno');

  perform set_config('request.jwt.claim.sub', v_dueno::text, false);
  perform set_config('request.jwt.claim.role', 'authenticated', false);

  -- Reparto exacto con residuos de centavos y base cero.
  v_partes := public.repartir_centavos(10.00, array[3.33, 3.33, 3.34]);
  if (v_partes[1] + v_partes[2] + v_partes[3]) <> 1000 then
    raise exception 'El reparto no suma el importe';
  end if;
  if v_partes[1] < 0 or v_partes[2] < 0 or v_partes[3] < 0 then
    raise exception 'El reparto dio un importe negativo';
  end if;
  v_partes := public.repartir_centavos(0.02, array[0.01, 0.01, 0.01]);
  if (v_partes[1] + v_partes[2] + v_partes[3]) <> 2 then
    raise exception 'El residuo de dos centavos no quedó exacto';
  end if;
  v_partes := public.repartir_centavos(5, array[0, 0]);
  if v_partes[1] <> 0 or v_partes[2] <> 0 then
    raise exception 'La base cero no quedó en cero';
  end if;

  perform public.abrir_caja(50000, 'Apertura de prueba', 'Prueba aislada');

  -- Canje de igual valor.
  v_pieza := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Canje igual', 'remera', '', '', 'M', 'negro', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 10000 where id = v_pieza;
  v_venta := (public.confirmar_venta(gen_random_uuid(), jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'tipo', 'ninguno', 'valor', '')), 'ninguno', 0, jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '10000.00', 'recibido', '10000.00')))->>'id')::uuid;
  v_pieza2 := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Canje igual nueva', 'remera', '', '', 'M', 'azul', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 10000 where id = v_pieza2;
  v_op := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta, 'cambio', 'cambio', 'aceptada', 'Canje de igual valor', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'destino', 'en_stock', 'observaciones', '')),
    '[]'::jsonb, jsonb_build_array(jsonb_build_object('piezaId', v_pieza2)), '[]'::jsonb
  );
  if (v_op->>'cobrado')::numeric <> 0 or (v_op->>'creditoAplicado')::numeric <> 10000 or (v_op->>'valorNuevo')::numeric <> 10000 then
    raise exception 'El canje igual no conservó los importes';
  end if;
  select descuento, total, valor_reconocido, credito_canje
    into v_desc, v_total, v_valor, v_credito
  from public.ventas where id = (v_op->>'ventaNuevaId')::uuid;
  if v_desc <> 0 or v_total <> 0 or v_valor <> 10000 or v_credito <> 10000 then
    raise exception 'El canje igual registró el crédito como descuento';
  end if;
  if exists (select 1 from public.movimientos_caja where motivo like 'Reintegro%' and created_at > now() - interval '1 minute') then
    raise exception 'El canje igual movió efectivo';
  end if;

  -- Devolución posterior de la prenda recibida.
  v_venta2 := (v_op->>'ventaNuevaId')::uuid;
  select neto into v_neto from public.creditos_venta(v_venta2) where pieza_id = v_pieza2;
  if v_neto <> 10000 then
    raise exception 'La prenda del canje no conservó el valor reconocido';
  end if;
  v_op2 := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta2, 'devolucion', 'error_carga', 'aceptada', 'Devolución de la prenda canjeada', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza2, 'destino', 'en_stock', 'observaciones', '')),
    jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '10000.00', 'estado', 'pendiente')),
    '[]'::jsonb, '[]'::jsonb
  );
  if (v_op2->>'reintegroPendiente')::numeric <> 10000 or (v_op2->>'reintegroRealizado')::numeric <> 0 then
    raise exception 'La devolución posterior no dejó el reintegro pendiente';
  end if;

  -- Canje con cobro de diferencia.
  v_pieza := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Canje cobro', 'remera', '', '', 'M', 'negro', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 10000 where id = v_pieza;
  v_venta := (public.confirmar_venta(gen_random_uuid(), jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'tipo', 'ninguno', 'valor', '')), 'ninguno', 0, jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '10000.00', 'recibido', '10000.00')))->>'id')::uuid;
  v_pieza2 := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Canje cobro nueva', 'remera', '', '', 'M', 'azul', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 15000 where id = v_pieza2;
  v_op := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta, 'cambio', 'cambio', 'aceptada', 'Canje con diferencia', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'destino', 'en_stock', 'observaciones', '')),
    jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '5000.00')),
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza2)), '[]'::jsonb
  );
  if (v_op->>'cobrado')::numeric <> 5000 or (v_op->>'valorNuevo')::numeric <> 15000 or (v_op->>'creditoAplicado')::numeric <> 10000 then
    raise exception 'El canje con cobro no registró la diferencia';
  end if;
  select total, descuento, valor_reconocido into v_total, v_desc, v_valor from public.ventas where id = (v_op->>'ventaNuevaId')::uuid;
  if v_total <> 5000 or v_desc <> 0 or v_valor <> 15000 then
    raise exception 'La entrega cobrada duplicó o descontó el valor';
  end if;

  -- Canje con reintegro pendiente, y un canje posterior no lo duplica.
  v_pieza := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Canje reintegro', 'remera', '', '', 'M', 'negro', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 10000 where id = v_pieza;
  v_venta := (public.confirmar_venta(gen_random_uuid(), jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'tipo', 'ninguno', 'valor', '')), 'ninguno', 0, jsonb_build_array(jsonb_build_object('medio', 'transferencia', 'importe', '10000.00')))->>'id')::uuid;
  v_pieza2 := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Canje reintegro nueva', 'remera', '', '', 'M', 'azul', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 8000 where id = v_pieza2;
  v_op := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta, 'cambio', 'cambio', 'aceptada', 'Canje con reintegro', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'destino', 'en_stock', 'observaciones', '')),
    jsonb_build_array(jsonb_build_object('medio', 'transferencia', 'importe', '2000.00', 'estado', 'realizado')),
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza2)), '[]'::jsonb
  );
  if (v_op->>'reintegroPendiente')::numeric <> 2000 or (v_op->>'reintegroRealizado')::numeric <> 0 or (v_op->>'valorNuevo')::numeric <> 8000 then
    raise exception 'El reintegro del canje no quedó pendiente';
  end if;
  if (v_op->'reintegros'->0->>'estado') <> 'pendiente' then
    raise exception 'La transferencia se marcó realizada sin entrega';
  end if;
  v_pieza3 := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Canje sucesivo', 'remera', '', '', 'M', 'verde', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 8000 where id = v_pieza3;
  v_op2 := public.confirmar_operacion_comercial(
    gen_random_uuid(), (v_op->>'ventaNuevaId')::uuid, 'cambio', 'cambio', 'aceptada', 'Segundo canje', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza2, 'destino', 'en_stock', 'observaciones', '')),
    '[]'::jsonb, jsonb_build_array(jsonb_build_object('piezaId', v_pieza3)), '[]'::jsonb
  );
  if (v_op2->>'valorDevuelto')::numeric <> 8000 or (v_op2->>'cobrado')::numeric <> 0 then
    raise exception 'El canje sucesivo no usó el valor reconocido';
  end if;
  select reintegro_pendiente into v_pendiente from public.operaciones_devolucion where id = (v_op->>'id')::uuid;
  if v_pendiente <> 2000 then
    raise exception 'El reintegro pendiente desapareció en el canje siguiente';
  end if;
  if (select count(*) from public.operaciones_devolucion where venta_id = v_venta and reintegro_pendiente = 2000) <> 1 then
    raise exception 'El reintegro pendiente se duplicó';
  end if;

  -- Confirmación duplicada del reintegro pendiente.
  v_reintegro := (v_op->'reintegros'->0->>'id')::uuid;
  perform public.marcar_reintegro_realizado(v_reintegro);
  perform public.marcar_reintegro_realizado(v_reintegro);
  select count(*) into v_movs from public.reintegros_devolucion where id = v_reintegro and estado = 'realizado';
  if v_movs <> 1 then
    raise exception 'La confirmación del reintegro no fue idempotente';
  end if;
  select reintegro_realizado, reintegro_pendiente into v_realizado, v_pendiente
  from public.operaciones_devolucion where id = (v_op->>'id')::uuid;
  if v_realizado <> 2000 or v_pendiente <> 0 then
    raise exception 'El resumen no separó el reintegro realizado';
  end if;

  -- Descuento general con residuo y pago combinado.
  v_pieza := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Descuento uno', 'remera', '', '', 'M', 'negro', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  v_pieza2 := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Descuento dos', 'remera', '', '', 'M', 'azul', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 10.00 where id = v_pieza;
  update public.piezas set precio_venta = 10.01 where id = v_pieza2;
  v_venta := (public.confirmar_venta(
    gen_random_uuid(),
    jsonb_build_array(
      jsonb_build_object('piezaId', v_pieza, 'tipo', 'ninguno', 'valor', ''),
      jsonb_build_object('piezaId', v_pieza2, 'tipo', 'ninguno', 'valor', '')
    ),
    'importe', 0.01,
    jsonb_build_array(
      jsonb_build_object('medio', 'efectivo', 'importe', '10.00', 'recibido', '10.00'),
      jsonb_build_object('medio', 'debito', 'importe', '10.00')
    )
  )->>'id')::uuid;
  select sum(neto) into v_neto from public.creditos_venta(v_venta);
  if v_neto <> 20.00 then
    raise exception 'El descuento general no conservó el total cobrado';
  end if;
  v_op := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta, 'devolucion', 'otro', 'aceptada', 'Devolución parcial con centavos', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'destino', 'en_stock', 'observaciones', '')),
    public.distribucion_autorizada(v_venta, (select neto from public.creditos_venta(v_venta) where pieza_id = v_pieza)),
    '[]'::jsonb, '[]'::jsonb
  );
  select coalesce(sum((elem->>'importe')::numeric), 0) into v_neto
  from jsonb_array_elements(v_op->'reintegros') elem;
  if v_neto <> (select importe_neto from public.devoluciones where operacion_id = (v_op->>'id')::uuid) then
    raise exception 'El reintegro proporcional no coincidió con el neto';
  end if;

  -- El empleado no puede cambiar la distribución aunque llame a PostgreSQL.
  perform set_config('request.jwt.claim.sub', v_empleado::text, false);
  v_fallo := false;
  begin
    perform public.confirmar_operacion_comercial(
      gen_random_uuid(), v_venta, 'devolucion', 'otro', 'aceptada', 'Empleada cambia el medio', '',
      jsonb_build_array(jsonb_build_object('piezaId', v_pieza2, 'destino', 'en_stock', 'observaciones', '')),
      jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', (select neto from public.creditos_venta(v_venta) where pieza_id = v_pieza2), 'estado', 'pendiente', 'sugerido', true)),
      '[]'::jsonb, '[]'::jsonb
    );
  exception when others then
    v_fallo := sqlerrm like '%dueño%';
  end;
  if not v_fallo then
    raise exception 'El empleado cambió la distribución desde PostgreSQL';
  end if;

  -- El dueño sí puede, con fundamento y auditoría.
  perform set_config('request.jwt.claim.sub', v_dueno::text, false);
  v_op := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta, 'devolucion', 'otro', 'aceptada', 'Dueña cambia el medio', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza2, 'destino', 'en_stock', 'observaciones', '')),
    jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', (select neto from public.creditos_venta(v_venta) where pieza_id = v_pieza2), 'estado', 'pendiente', 'motivoExcepcion', 'La clienta pidió efectivo')),
    '[]'::jsonb, '[]'::jsonb
  );
  if not exists (
    select 1 from public.auditoria
    where entidad_id = (v_op->>'id')::uuid and accion = 'reintegro_excepcion' and usuario_id = v_dueno
  ) then
    raise exception 'La excepción no quedó auditada';
  end if;

  -- Reclamo rechazado.
  v_pieza := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Reclamo', 'remera', '', '', 'M', 'negro', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 3000 where id = v_pieza;
  v_venta := (public.confirmar_venta(gen_random_uuid(), jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'tipo', 'ninguno', 'valor', '')), 'ninguno', 0, jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', (select precio_venta from public.piezas where id = v_pieza), 'recibido', (select precio_venta from public.piezas where id = v_pieza))))->>'id')::uuid;
  v_op := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta, 'devolucion', 'defecto', 'rechazada', 'No corresponde aceptar el reclamo', 'Sin evidencia suficiente',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'destino', 'en_stock', 'observaciones', 'Sin daño de origen')),
    '[]'::jsonb, '[]'::jsonb,
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'ruta', v_tenant::text || '/devoluciones/' || v_venta::text || '/estado.webp'))
  );
  select estado into v_estado from public.piezas where id = v_pieza;
  if v_estado <> 'vendido' then
    raise exception 'El rechazo cambió el stock';
  end if;
  if not exists (
    select 1 from public.devoluciones
    where operacion_id = (v_op->>'id')::uuid and reingresa_a_stock = false and decision = 'rechazada'
  ) then
    raise exception 'El rechazo no dejó reingresa_a_stock en falso';
  end if;
  if (v_op->>'reintegroPendiente')::numeric <> 0 or (v_op->>'reintegroRealizado')::numeric <> 0 then
    raise exception 'El rechazo generó un reintegro';
  end if;
  if not exists (select 1 from public.fotos_devolucion where operacion_id = (v_op->>'id')::uuid) then
    raise exception 'El rechazo no conservó la evidencia';
  end if;
  select total into v_total from public.ventas where id = v_venta;
  if v_total <> 3000 then
    raise exception 'El rechazo cambió la venta original';
  end if;

  -- Cambio parcial de una compra con dos unidades, y reventa de la devuelta.
  v_pieza := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Parcial uno', 'remera', '', '', 'M', 'negro', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  v_pieza2 := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Parcial dos', 'remera', '', '', 'M', 'azul', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 4000 where id in (v_pieza, v_pieza2);
  v_venta := (public.confirmar_venta(
    gen_random_uuid(),
    jsonb_build_array(
      jsonb_build_object('piezaId', v_pieza, 'tipo', 'ninguno', 'valor', ''),
      jsonb_build_object('piezaId', v_pieza2, 'tipo', 'ninguno', 'valor', '')
    ),
    'ninguno', 0,
    jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '8000.00', 'recibido', '8000.00'))
  )->>'id')::uuid;
  v_pieza3 := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Parcial nueva', 'remera', '', '', 'M', 'verde', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 4000 where id = v_pieza3;
  v_op := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta, 'cambio', 'cambio', 'aceptada', 'Cambio de una sola unidad', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'destino', 'en_stock', 'observaciones', '')),
    '[]'::jsonb, jsonb_build_array(jsonb_build_object('piezaId', v_pieza3)), '[]'::jsonb
  );
  if (select estado from public.piezas where id = v_pieza2) <> 'vendido' then
    raise exception 'El cambio parcial movió la unidad que no se eligió';
  end if;
  v_venta2 := (public.confirmar_venta(gen_random_uuid(), jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'tipo', 'ninguno', 'valor', '')), 'ninguno', 0, jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '4000.00', 'recibido', '4000.00')))->>'id')::uuid;
  v_op2 := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta2, 'devolucion', 'error_carga', 'aceptada', 'Devolución de la reventa', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'destino', 'en_stock', 'observaciones', '')),
    jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '4000.00', 'estado', 'pendiente')),
    '[]'::jsonb, '[]'::jsonb
  );
  if (v_op2->>'valorDevuelto')::numeric <> 4000 then
    raise exception 'La reventa no usó el importe de la venta nueva';
  end if;

  -- Cierre y nueva sesión el mismo día. El cierre anterior no cambia.
  select id, efectivo_esperado into v_sesion, v_cierre from (
    select s.id, public.efectivo_esperado(s.id) as efectivo_esperado
    from public.sesiones_caja s where s.tenant_id = v_tenant and s.estado = 'abierta'
  ) s;
  perform public.cerrar_caja(v_cierre, 'Cierre de prueba');
  perform public.abrir_caja(1200, 'Nueva sesión', 'Apertura excepcional de prueba');
  if (select estado from public.sesiones_caja where id = v_sesion) <> 'cerrada' then
    raise exception 'La sesión cerrada se modificó';
  end if;
  if (select efectivo_contado from public.sesiones_caja where id = v_sesion) <> v_cierre then
    raise exception 'El cierre histórico cambió';
  end if;
  if (select count(*) from public.sesiones_caja where tenant_id = v_tenant) <> 2 then
    raise exception 'No quedó registrada la segunda sesión';
  end if;

  -- Desempate canónico, independiente del orden de entrada.
  if public.distribucion_desde_medios(0.02, array['transferencia','efectivo','debito','credito'], array[1,1,1,1])
     is distinct from public.distribucion_desde_medios(0.02, array['credito','debito','efectivo','transferencia'], array[1,1,1,1]) then
    raise exception 'El desempate cambió al invertir el orden';
  end if;
  if (select string_agg(medio || ':' || round(importe, 2), ',' order by medio)
      from jsonb_to_recordset(public.distribucion_desde_medios(0.02, array['transferencia','efectivo','debito','credito'], array[1,1,1,1])) as x(medio text, importe numeric))
     <> 'credito:0.01,debito:0.01' then
    raise exception 'Los dos centavos no siguieron el identificador del medio';
  end if;
  if (select string_agg(medio || ':' || round(importe, 2), ',' order by medio)
      from jsonb_to_recordset(public.distribucion_desde_medios(100.01, array['transferencia','efectivo'], array[50,50])) as x(medio text, importe numeric))
     <> 'efectivo:50.01,transferencia:50.00' then
    raise exception 'El centavo de 100,01 no quedó en el medio canónico';
  end if;
  if (select string_agg(medio || ':' || round(importe, 2), ',' order by medio)
      from jsonb_to_recordset(public.distribucion_desde_medios(100.01, array['efectivo','transferencia'], array[50,50])) as x(medio text, importe numeric))
     <> 'efectivo:50.01,transferencia:50.00' then
    raise exception 'El orden de entrada cambió el reparto de 100,01';
  end if;

  -- Rollback: una foto inválida no deja la operación a medias.
  v_pieza := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Rollback', 'remera', '', '', 'M', 'negro', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 2500 where id = v_pieza;
  v_venta := (public.confirmar_venta(gen_random_uuid(), jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'tipo', 'ninguno', 'valor', '')), 'ninguno', 0, jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '2500.00', 'recibido', '2500.00')))->>'id')::uuid;
  select estado into v_pieza_estado from public.piezas where id = v_pieza;
  select total into v_venta_total from public.ventas where id = v_venta;
  select count(*) into v_ops from public.operaciones_devolucion;
  select count(*) into v_devs from public.devoluciones;
  select count(*) into v_stocks from public.movimientos_stock;
  select count(*) into v_cajas from public.movimientos_caja;
  select count(*) into v_reints from public.reintegros_devolucion;
  select count(*) into v_ventas from public.ventas;
  select count(*) into v_audits from public.auditoria where accion in ('devolucion_confirmada', 'reintegro_excepcion');
  v_fallo := false;
  begin
    perform public.confirmar_operacion_comercial(
      gen_random_uuid(), v_venta, 'devolucion', 'otro', 'aceptada', 'Foto inválida', '',
      jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'destino', 'en_stock', 'observaciones', '')),
      jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '2500.00', 'estado', 'pendiente')),
      '[]'::jsonb,
      jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'ruta', 'otra/tienda.webp'))
    );
  exception when others then
    v_fallo := true;
  end;
  if not v_fallo or (select estado from public.piezas where id = v_pieza) <> 'vendido' then
    raise exception 'El error intermedio no revirtió la devolución';
  end if;
  if exists (select 1 from public.devoluciones where venta_id = v_venta) then
    raise exception 'El error intermedio dejó una devolución';
  end if;
  if (select estado from public.piezas where id = v_pieza) is distinct from v_pieza_estado
     or (select total from public.ventas where id = v_venta) is distinct from v_venta_total
     or (select count(*) from public.operaciones_devolucion) <> v_ops
     or (select count(*) from public.devoluciones) <> v_devs
     or (select count(*) from public.movimientos_stock) <> v_stocks
     or (select count(*) from public.movimientos_caja) <> v_cajas
     or (select count(*) from public.reintegros_devolucion) <> v_reints
     or (select count(*) from public.ventas) <> v_ventas
     or (select count(*) from public.auditoria where accion in ('devolucion_confirmada', 'reintegro_excepcion')) <> v_audits then
    raise exception 'El error intermedio dejó registros parciales';
  end if;

  -- Reconstrucción histórica inequívoca y caso ambiguo.
  v_pieza := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Historica', 'remera', '', '', 'M', 'negro', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 10000 where id = v_pieza;
  v_venta := (public.confirmar_venta(gen_random_uuid(), jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'tipo', 'ninguno', 'valor', '')), 'ninguno', 0, jsonb_build_array(jsonb_build_object('medio', 'efectivo', 'importe', '10000.00', 'recibido', '10000.00')))->>'id')::uuid;
  v_pieza2 := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Historica nueva', 'remera', '', '', 'M', 'azul', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 10000 where id = v_pieza2;
  v_op := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta, 'cambio', 'cambio', 'aceptada', 'Canje histórico simulado', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'destino', 'en_stock', 'observaciones', '')),
    '[]'::jsonb, jsonb_build_array(jsonb_build_object('piezaId', v_pieza2)), '[]'::jsonb
  );
  alter table public.operaciones_devolucion disable trigger trg_operacion_devolucion_interna;
  alter table public.ventas disable trigger trg_venta_inmutable;
  alter table public.ventas disable trigger trg_venta_interna;
  alter table public.ventas disable trigger trg_exigir_tenant_venta;
  alter table public.venta_items disable trigger trg_item_interno;
  alter table public.venta_items disable trigger trg_exigir_tenant_item;
  update public.operaciones_devolucion
     set valor_devuelto = 0, credito_reconocido = 0, credito_aplicado = 0, valor_nuevo = 0,
         reintegro_pendiente = 0, reintegro_realizado = 0, credito = 0, reintegrado = 0
   where id = (v_op->>'id')::uuid;
  update public.ventas set descuento = 10000, total = 0, credito_canje = 0, valor_reconocido = null
   where id = (v_op->>'ventaNuevaId')::uuid;
  update public.venta_items set valor_reconocido = null where venta_id = (v_op->>'ventaNuevaId')::uuid;
  perform public.reconstruir_devoluciones_historicas();
  if (select valor_nuevo from public.operaciones_devolucion where id = (v_op->>'id')::uuid) <> 10000
     or (select credito_aplicado from public.operaciones_devolucion where id = (v_op->>'id')::uuid) <> 10000
     or (select descuento from public.ventas where id = (v_op->>'ventaNuevaId')::uuid) <> 0
     or (select valor_reconocido from public.ventas where id = (v_op->>'ventaNuevaId')::uuid) <> 10000 then
    raise exception 'La reconstrucción histórica no recuperó el canje';
  end if;
  update public.devoluciones set importe_neto = null where operacion_id = (v_op->>'id')::uuid;
  update public.operaciones_devolucion
     set valor_devuelto = 0, credito_reconocido = 0, credito_aplicado = 0, valor_nuevo = 0
   where id = (v_op->>'id')::uuid;
  perform public.reconstruir_devoluciones_historicas();
  if not exists (select 1 from public.devoluciones_revision where operacion_id = (v_op->>'id')::uuid) then
    raise exception 'El caso ambiguo no quedó para revisión';
  end if;
  if (select valor_devuelto from public.operaciones_devolucion where id = (v_op->>'id')::uuid) <> 0 then
    raise exception 'El caso ambiguo se actualizó solo';
  end if;
  alter table public.venta_items enable trigger trg_exigir_tenant_item;
  alter table public.venta_items enable trigger trg_item_interno;
  alter table public.ventas enable trigger trg_exigir_tenant_venta;
  alter table public.ventas enable trigger trg_venta_interna;
  alter table public.ventas enable trigger trg_venta_inmutable;
  alter table public.operaciones_devolucion enable trigger trg_operacion_devolucion_interna;

  -- El empleado confirma un reparto legítimo, también con el orden invertido.
  v_pieza := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Reparto empleado', 'remera', '', '', 'M', 'negro', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 100.01 where id = v_pieza;
  v_venta := (public.confirmar_venta(
    gen_random_uuid(),
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'tipo', 'ninguno', 'valor', '')),
    'ninguno', 0,
    jsonb_build_array(
      jsonb_build_object('medio', 'transferencia', 'importe', '50.00'),
      jsonb_build_object('medio', 'efectivo', 'importe', '50.01', 'recibido', '50.01')
    )
  )->>'id')::uuid;
  perform set_config('request.jwt.claim.sub', v_empleado::text, false);
  v_op := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta, 'devolucion', 'otro', 'aceptada', 'Empleada confirma el reparto', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'destino', 'en_stock', 'observaciones', '')),
    jsonb_build_array(
      jsonb_build_object('medio', 'transferencia', 'importe', '50.00', 'estado', 'pendiente'),
      jsonb_build_object('medio', 'efectivo', 'importe', '50.01', 'estado', 'pendiente')
    ),
    '[]'::jsonb, '[]'::jsonb
  );
  if (v_op->>'reintegroPendiente')::numeric <> 100.01 then
    raise exception 'El empleado no pudo confirmar el reparto legítimo';
  end if;
  if exists (
    select 1 from public.auditoria
    where entidad_id = (v_op->>'id')::uuid and accion = 'reintegro_excepcion'
  ) then
    raise exception 'El reparto legítimo se trató como excepción';
  end if;

  -- Medios históricos después de varios canjes.
  perform set_config('request.jwt.claim.sub', v_dueno::text, false);
  v_pieza := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Cadena uno', 'remera', '', '', 'M', 'negro', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 80 where id = v_pieza;
  v_venta := (public.confirmar_venta(
    gen_random_uuid(),
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'tipo', 'ninguno', 'valor', '')),
    'ninguno', 0,
    jsonb_build_array(
      jsonb_build_object('medio', 'efectivo', 'importe', '40.00', 'recibido', '40.00'),
      jsonb_build_object('medio', 'transferencia', 'importe', '40.00')
    )
  )->>'id')::uuid;
  v_pieza2 := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Cadena dos', 'remera', '', '', 'M', 'azul', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 80 where id = v_pieza2;
  v_op := public.confirmar_operacion_comercial(
    gen_random_uuid(), v_venta, 'cambio', 'cambio', 'aceptada', 'Primer canje de la cadena', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza, 'destino', 'en_stock', 'observaciones', '')),
    '[]'::jsonb, jsonb_build_array(jsonb_build_object('piezaId', v_pieza2)), '[]'::jsonb
  );
  v_pieza3 := ((public.ingresar_mercaderia(gen_random_uuid(), null, 'Cadena tres', 'remera', '', '', 'M', 'verde', 1, 1000, '', null, null, null, null, null))->'piezaIds'->>0)::uuid;
  update public.piezas set precio_venta = 80 where id = v_pieza3;
  v_op2 := public.confirmar_operacion_comercial(
    gen_random_uuid(), (v_op->>'ventaNuevaId')::uuid, 'cambio', 'cambio', 'aceptada', 'Segundo canje de la cadena', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza2, 'destino', 'en_stock', 'observaciones', '')),
    '[]'::jsonb, jsonb_build_array(jsonb_build_object('piezaId', v_pieza3)), '[]'::jsonb
  );
  if (select string_agg(medio::text || ':' || round(importe, 2), ',' order by medio::text)
      from public.pagos_reconocidos((v_op2->>'ventaNuevaId')::uuid))
     <> 'efectivo:40.00,transferencia:40.00' then
    raise exception 'Los medios históricos no se reconstruyeron después de los canjes';
  end if;
  if public.distribucion_autorizada((v_op2->>'ventaNuevaId')::uuid, 80)
     is distinct from public.distribucion_desde_medios(80, array['transferencia','efectivo'], array[40,40]) then
    raise exception 'El reparto histórico dependió del orden reconstruido';
  end if;
  perform set_config('request.jwt.claim.sub', v_empleado::text, false);
  v_op := public.confirmar_operacion_comercial(
    gen_random_uuid(), (v_op2->>'ventaNuevaId')::uuid, 'devolucion', 'otro', 'aceptada', 'Empleada devuelve la cadena', '',
    jsonb_build_array(jsonb_build_object('piezaId', v_pieza3, 'destino', 'en_stock', 'observaciones', '')),
    public.distribucion_autorizada((v_op2->>'ventaNuevaId')::uuid, 80),
    '[]'::jsonb, '[]'::jsonb
  );
  if (v_op->>'valorDevuelto')::numeric <> 80 then
    raise exception 'La devolución de la cadena no usó el valor reconocido';
  end if;
  perform set_config('request.jwt.claim.sub', v_dueno::text, false);

  -- Aislamiento.
  perform set_config('request.jwt.claim.sub', v_otro::text, false);
  v_fallo := false;
  begin
    perform public.venta_para_devolucion(v_venta);
  exception when others then
    v_fallo := true;
  end;
  if not v_fallo then
    raise exception 'Otro comercio leyó la venta';
  end if;

  -- La limpieza no puede ejecutarse.
  v_fallo := false;
  begin
    perform public.retirar_prueba_devolucion('Prueba devolución');
  exception when others then
    v_fallo := true;
  end;
  if not v_fallo then
    raise exception 'La limpieza de pruebas siguió habilitada';
  end if;
end $$;

select 'PRUEBAS_OK';
