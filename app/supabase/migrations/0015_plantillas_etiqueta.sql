-- Fase 4.5.3. Plantillas de hojas troqueladas, separadas por comercio.
-- No modifica ventas, piezas ni las migraciones anteriores.

create table public.plantillas_etiqueta (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  nombre text not null check (char_length(btrim(nombre)) between 1 and 60),
  orientacion text not null check (orientacion in ('vertical', 'horizontal')),
  ancho_mm numeric(6,2) not null check (ancho_mm between 25 and 120),
  alto_mm numeric(6,2) not null check (alto_mm between 20 and 160),
  margen_superior_mm numeric(6,2) not null check (margen_superior_mm between 0 and 40),
  margen_inferior_mm numeric(6,2) not null check (margen_inferior_mm between 0 and 40),
  margen_izquierdo_mm numeric(6,2) not null check (margen_izquierdo_mm between 0 and 40),
  margen_derecho_mm numeric(6,2) not null check (margen_derecho_mm between 0 and 40),
  separacion_horizontal_mm numeric(6,2) not null check (separacion_horizontal_mm between 0 and 20),
  separacion_vertical_mm numeric(6,2) not null check (separacion_vertical_mm between 0 and 20),
  filas integer not null check (filas between 1 and 30),
  columnas integer not null check (columnas between 1 and 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, nombre),
  check (
    margen_izquierdo_mm + columnas * ancho_mm + (columnas - 1) * separacion_horizontal_mm + margen_derecho_mm
    <= case when orientacion = 'horizontal' then 297 else 210 end
  ),
  check (
    margen_superior_mm + filas * alto_mm + (filas - 1) * separacion_vertical_mm + margen_inferior_mm
    <= case when orientacion = 'horizontal' then 210 else 297 end
  )
);

create index plantillas_etiqueta_tenant on public.plantillas_etiqueta (tenant_id, nombre);

alter table public.plantillas_etiqueta enable row level security;
alter table public.plantillas_etiqueta force row level security;

create policy plantillas_etiqueta_leer on public.plantillas_etiqueta
  for select to authenticated
  using (tenant_id = public.current_tenant());

create policy plantillas_etiqueta_crear on public.plantillas_etiqueta
  for insert to authenticated
  with check (tenant_id = public.current_tenant());

create policy plantillas_etiqueta_editar on public.plantillas_etiqueta
  for update to authenticated
  using (tenant_id = public.current_tenant())
  with check (tenant_id = public.current_tenant());

create policy plantillas_etiqueta_borrar on public.plantillas_etiqueta
  for delete to authenticated
  using (tenant_id = public.current_tenant());

grant select, insert, update, delete on public.plantillas_etiqueta to authenticated;
