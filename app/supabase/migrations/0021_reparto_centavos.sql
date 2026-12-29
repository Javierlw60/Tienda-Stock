-- El reparto en centavos usa enteros grandes para no desbordar.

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

insert into supabase_migrations.schema_migrations (version, name)
values ('0021', 'reparto_centavos')
on conflict (version) do nothing;

notify pgrst, 'reload schema';
