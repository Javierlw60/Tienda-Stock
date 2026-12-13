-- Los triggers corrían como el usuario autenticado y no podían ejecutar
-- laboratorio_mismo_comercio, porque esa función no se concede a la sesión.
-- Como security definer siguen aislando comercios sin abrir la función al cliente.

create or replace function public.laboratorio_foto_guardar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.laboratorio_mismo_comercio(new.modelo_id, new.tenant_id) then
    raise exception 'La foto de prueba no pertenece a este comercio';
  end if;
  if new.ruta <> new.tenant_id::text || '/' || new.id::text || '.webp' then
    raise exception 'La ruta de la foto de prueba no coincide con el comercio';
  end if;
  if (
    select count(*) from public.laboratorio_fotos where modelo_id = new.modelo_id
  ) >= 6 then
    raise exception 'Cada modelo de prueba acepta hasta 6 fotografías';
  end if;
  return new;
end;
$$;

create or replace function public.laboratorio_prueba_guardar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' then
    if old.estado = 'cerrada' then
      raise exception 'La prueba ya está cerrada';
    end if;
    if new.tenant_id is distinct from old.tenant_id
       or new.conjunto is distinct from old.conjunto
       or new.candidatos is distinct from old.candidatos
       or new.ms_decodificacion is distinct from old.ms_decodificacion
       or new.ms_extraccion is distinct from old.ms_extraccion
       or new.ms_busqueda is distinct from old.ms_busqueda
       or new.ms_total is distinct from old.ms_total
       or new.heap_mb is distinct from old.heap_mb
       or new.modelo_consultado_id is distinct from old.modelo_consultado_id
       or new.creado_en is distinct from old.creado_en
    then
      raise exception 'No se pueden alterar las mediciones de la prueba';
    end if;
  end if;
  if new.modelo_consultado_id is not null
     and not public.laboratorio_mismo_comercio(new.modelo_consultado_id, new.tenant_id) then
    raise exception 'La foto consultada es de otro comercio';
  end if;
  if new.modelo_elegido_id is not null
     and not public.laboratorio_mismo_comercio(new.modelo_elegido_id, new.tenant_id) then
    raise exception 'El modelo elegido es de otro comercio';
  end if;
  return new;
end;
$$;

revoke all on function public.laboratorio_foto_guardar() from public, anon, authenticated;
revoke all on function public.laboratorio_prueba_guardar() from public, anon, authenticated;
