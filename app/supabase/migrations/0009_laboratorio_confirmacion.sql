-- Una consulta cerrada solo puede quedar asociada a un modelo que ella misma devolvió.
-- No reescribe pruebas ya guardadas.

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
  if new.estado = 'cerrada' and new.error is null and new.ninguna = false then
    if jsonb_typeof(new.candidatos) is distinct from 'array'
       or not exists (
         select 1
         from jsonb_array_elements(new.candidatos) elem
         where elem->>'modeloId' = new.modelo_elegido_id::text
       )
    then
      raise exception 'El modelo elegido no está entre los candidatos de la consulta';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.laboratorio_prueba_guardar() from public, anon, authenticated;
