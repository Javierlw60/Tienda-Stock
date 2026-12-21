-- Prepara la vidriera solo cuando el dueño lo pide en el ingreso.
-- Cambia la fotografía de esta ruta y, si corresponde, el modelo.
-- No toca las fotografías de otras variantes.

create or replace function public.preparar_vidriera_del_ingreso(
  p_modelo uuid,
  p_ruta text,
  p_mostrar boolean
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_foto uuid;
  v_dueno boolean := public.current_rol() = 'dueno';
begin
  if public.current_tenant() is null or auth.uid() is null then
    raise exception 'Sesión inválida';
  end if;
  if p_modelo is null or p_ruta is null or btrim(p_ruta) = '' then
    return jsonb_build_object(
      'aplicado', false,
      'motivo', 'Falta la fotografía de esta prenda. Quedó solo en stock.'
    );
  end if;

  select f.id into v_foto
  from public.fotografias f
  where f.tenant_id = public.current_tenant()
    and f.modelo_id = p_modelo
    and f.ruta = p_ruta;

  if v_foto is null then
    return jsonb_build_object(
      'aplicado', false,
      'motivo', 'La fotografía no corresponde a este modelo. Quedó solo en stock.'
    );
  end if;

  if not v_dueno then
    if coalesce(p_mostrar, false) then
      return jsonb_build_object(
        'aplicado', false,
        'publicacion', 'borrador',
        'motivo', 'La prenda quedó en stock. La vidriera la prepara el dueño, así que sigue sin publicar.'
      );
    end if;
    return jsonb_build_object('aplicado', true, 'publicacion', 'stock');
  end if;

  update public.fotografias
     set publicar = coalesce(p_mostrar, false)
   where id = v_foto
     and tenant_id = public.current_tenant()
     and modelo_id = p_modelo;

  if coalesce(p_mostrar, false) then
    update public.modelos
       set estado_publicacion = 'listo',
           oculto = false
     where id = p_modelo
       and tenant_id = public.current_tenant();
    return jsonb_build_object('aplicado', true, 'publicacion', 'listo', 'foto', v_foto);
  end if;

  return jsonb_build_object('aplicado', true, 'publicacion', 'stock', 'foto', v_foto);
end $$;

revoke all on function public.preparar_vidriera_del_ingreso(uuid, text, boolean) from public, anon;
grant execute on function public.preparar_vidriera_del_ingreso(uuid, text, boolean) to authenticated;

insert into supabase_migrations.schema_migrations (version, name)
values ('0016', 'vidriera_ingreso')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
