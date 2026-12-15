-- El cierre con diferencia exige una observación. No altera ventas ya registradas.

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
  v_diferencia numeric;
  v_resultado text;
  v_nota text := nullif(btrim(coalesce(p_observaciones, '')), '');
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
  if v_nota is not null and char_length(v_nota) > 500 then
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
  v_diferencia := p_efectivo_contado - v_esperado;
  if v_diferencia <> 0 and v_nota is null then
    raise exception 'Si hay diferencia, la observación es obligatoria';
  end if;
  v_resultado := case
    when v_diferencia = 0 then 'equilibrada'
    when v_diferencia < 0 then 'faltante'
    else 'sobrante'
  end;

  perform set_config('app.venta_interna', 'si', true);
  update public.sesiones_caja
     set estado = 'cerrada',
         cerrada_por = v_usuario,
         cerrada_en = now(),
         efectivo_contado = p_efectivo_contado,
         observaciones_cierre = v_nota,
         efectivo_esperado = v_esperado,
         diferencia = v_diferencia
   where id = v_sesion;

  insert into public.auditoria (tenant_id, usuario_id, accion, entidad, entidad_id, detalle)
  values (
    v_tenant, v_usuario, 'caja_cerrada', 'sesiones_caja', v_sesion,
    jsonb_build_object(
      'esperado', v_esperado,
      'contado', p_efectivo_contado,
      'diferencia', v_diferencia,
      'resultado', v_resultado
    )
  );

  return jsonb_build_object(
    'sesionId', v_sesion,
    'esperado', v_esperado,
    'contado', p_efectivo_contado,
    'diferencia', v_diferencia,
    'resultado', v_resultado
  );
end $$;

insert into supabase_migrations.schema_migrations (version, name)
values ('0013', 'cierre_con_observacion')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
