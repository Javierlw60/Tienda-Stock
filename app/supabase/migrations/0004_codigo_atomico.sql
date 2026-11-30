-- Asigna el código de prenda con un contador por tienda.
-- El incremento queda bloqueado en la fila, así dos altas simultáneas no comparten número.
-- Los códigos ya cargados se conservan. La numeración automática sigue empezando en 1000.

create table public.contadores_pieza (
  tenant_id uuid primary key references public.tenants(id) on delete cascade,
  ultimo integer not null
);

insert into public.contadores_pieza (tenant_id, ultimo)
select tenants.id, coalesce(max(piezas.codigo), 999)
from public.tenants
left join public.piezas on piezas.tenant_id = tenants.id
group by tenants.id;

alter table public.contadores_pieza enable row level security;
alter table public.contadores_pieza force row level security;
revoke all on table public.contadores_pieza from public, anon, authenticated;

create or replace function public.set_codigo_pieza()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  asignado integer;
begin
  if new.codigo is null then
    insert into public.contadores_pieza as contador (tenant_id, ultimo)
    values (new.tenant_id, 1000)
    on conflict (tenant_id) do update
      set ultimo = contador.ultimo + 1
    returning ultimo into asignado;
    new.codigo := asignado;
  else
    if new.codigo < 1000 then
      raise exception 'El código de artículo debe ser >= 1000';
    end if;
    insert into public.contadores_pieza as contador (tenant_id, ultimo)
    values (new.tenant_id, new.codigo)
    on conflict (tenant_id) do update
      set ultimo = greatest(contador.ultimo, excluded.ultimo);
  end if;

  if new.codigo < 1000 then
    raise exception 'El código de artículo debe ser >= 1000';
  end if;
  return new;
end $$;

revoke all on function public.set_codigo_pieza() from public, anon, authenticated;
