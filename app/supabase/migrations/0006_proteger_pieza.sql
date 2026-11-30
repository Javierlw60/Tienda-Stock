-- La protección de 0002 también corre en el alta.
-- Esta función conserva ese comportamiento y suma las reglas del inventario.

drop trigger if exists trg_proteger_pieza on public.piezas;

create or replace function public.proteger_pieza()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
begin
  if tg_op = 'INSERT' then
    if coalesce(auth.role(), '') is distinct from 'service_role'
       and public.current_rol() is distinct from 'dueno' then
      new.coeficiente_particular := null;
      new.llave_activa := false;
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.tenant_id is distinct from old.tenant_id
     or new.codigo is distinct from old.codigo then
    raise exception 'No se puede cambiar la identidad de la prenda';
  end if;

  if coalesce(auth.role(), '') = 'service_role' then
    return new;
  end if;

  if new.fecha_ingreso is distinct from old.fecha_ingreso
     or (new.modelo_id is distinct from old.modelo_id and old.modelo_id is not null) then
    raise exception 'Ese dato de la prenda no se puede cambiar';
  end if;

  if new.estado is distinct from old.estado
     or new.fecha_salida is distinct from old.fecha_salida then
    if current_setting('app.ajuste_interno', true) is distinct from 'si' then
      raise exception 'El estado se cambia con un ajuste registrado';
    end if;
  end if;

  if new.precio_compra is distinct from old.precio_compra
     or new.precio_oferta is distinct from old.precio_oferta then
    if public.current_rol() is distinct from 'dueno' then
      raise exception 'El costo lo cambia el dueño';
    end if;
  end if;

  if new.coeficiente_particular is distinct from old.coeficiente_particular
     or new.llave_activa is distinct from old.llave_activa then
    if public.current_rol() is distinct from 'dueno' then
      raise exception 'Solo el dueño puede cambiar coeficientes';
    end if;
  end if;

  if new.variante_id is distinct from old.variante_id and new.variante_id is not null then
    if not exists (
      select 1
      from public.variantes
      where id = new.variante_id
        and tenant_id = new.tenant_id
        and modelo_id = new.modelo_id
    ) then
      raise exception 'La variante no pertenece al modelo';
    end if;
  end if;

  return new;
end $$;

revoke all on function public.proteger_pieza() from public, anon, authenticated;
