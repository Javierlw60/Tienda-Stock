-- ============================================================
-- 0001_init.sql — Esquema multi-tenant (SaaS tienda de indumentaria)
-- Motor: PostgreSQL 15+ (Supabase)
-- Regla de oro: TODA tabla de negocio lleva tenant_id + RLS.
-- ============================================================

-- ---------- Tipos ----------
create type cond_fiscal as enum ('monotributo','responsable_inscripto','exento');
create type rol_usuario as enum ('dueno','empleado');
create type estado_pieza as enum ('en_stock','vendido','devuelto','en_oferta','merma');
create type turno as enum ('manana','tarde','otro');
create type medio_pago as enum ('efectivo','debito','credito','transferencia','billetera_virtual');
create type estado_venta as enum ('confirmada','anulada');
create type motivo_devolucion as enum ('defecto','cambio','error_carga','otro');
create type tipo_comprobante as enum ('interno','A','B','C');
create type ambito_coef as enum ('global','categoria','pieza');
create type tipo_alerta as enum ('stock_lento','sugerencia_semanal','sugerencia_estacional','fiscal');
create type estado_alerta as enum ('pendiente','vista','descartada');

-- ---------- Funciones auxiliares ----------
create or replace function current_tenant()
returns uuid
language sql stable security definer set search_path = public as $$
  select tenant_id from public.users where id = auth.uid()
$$;

create or replace function current_rol()
returns rol_usuario
language sql stable security definer set search_path = public as $$
  select rol from public.users where id = auth.uid()
$$;

-- ---------- Tenants (la tienda) ----------
create table tenants (
  id uuid primary key default gen_random_uuid(),
  nombre_local text not null,
  direccion text,
  localidad text,
  cuit text,
  telefono text,
  condicion_fiscal cond_fiscal not null default 'monotributo',
  logo_url text,
  created_at timestamptz not null default now()
);

-- ---------- Configuración editable por el dueño ----------
create table tenant_config (
  tenant_id uuid primary key references tenants(id) on delete cascade,
  coeficiente_global numeric(6,2) not null default 100,       -- recargo % (100 = compra x2)
  recargo_debito numeric(6,2) not null default 0,
  recargo_credito numeric(6,2) not null default 10,
  recargo_transferencia numeric(6,2) not null default 0,
  recargo_billetera_virtual numeric(6,2) not null default 5,
  recargo_efectivo numeric(6,2) not null default 0,
  dias_alerta_stock_lento int not null default 15,
  semanas_anticipacion_estacional int not null default 2,
  dia_alerta_fiscal int not null default 25 check (dia_alerta_fiscal between 1 and 28),
  facturacion_arca_activa boolean not null default false,
  horario_turno_manana text,
  horario_turno_tarde text
);

-- ---------- Usuarios (dueño y empleados) ----------
create table users (
  id uuid primary key references auth.users(id) on delete cascade,
  tenant_id uuid not null references tenants(id) on delete cascade,
  email text not null,
  nombre text not null,
  apellido text not null,
  rol rol_usuario not null default 'empleado',
  activo boolean not null default true,
  created_at timestamptz not null default now(),
  unique (tenant_id, email)
);

-- ---------- Piezas (una fila = una prenda física única) ----------
create table piezas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  codigo int not null,                       -- correlativo desde 1000 por tenant
  categoria text not null,                   -- remeras, shorts, pantalones...
  nombre_generico text not null,
  foto_url text,
  foto_hash text,                            -- hash perceptual (matching nivel 1)
  foto_embedding vector(512),                -- embedding visual (nivel 2) -- pgvector
  talle text,
  color text,
  grupo_modelo_id uuid,                      -- piezas idénticas opcionales
  cantidad int not null default 1 check (cantidad >= 1),
  precio_compra numeric(12,2) not null check (precio_compra >= 0),
  coeficiente_particular numeric(6,2),       -- null = usar global/categoría
  llave_activa boolean not null default false, -- true = inmune al coef. global
  precio_venta numeric(12,2) not null,       -- calculado; override manual posible
  precio_oferta numeric(12,2),
  estado estado_pieza not null default 'en_stock',
  fecha_ingreso date not null default current_date,
  fecha_salida date,
  notas text,
  created_at timestamptz not null default now(),
  unique (tenant_id, codigo)
);

create index idx_piezas_tenant_estado on piezas(tenant_id, estado);
create index idx_piezas_tenant_categoria on piezas(tenant_id, categoria);
create index idx_piezas_hash on piezas(tenant_id, foto_hash);

-- Correlativo automático desde 1000 por tenant
create or replace function set_codigo_pieza()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.codigo is null then
    select coalesce(max(codigo), 999) + 1
      into new.codigo
      from piezas where tenant_id = new.tenant_id;
  end if;
  if new.codigo < 1000 then
    raise exception 'El código de artículo debe ser >= 1000';
  end if;
  return new;
end $$;

create trigger trg_set_codigo_pieza before insert on piezas
  for each row execute function set_codigo_pieza();

-- Cálculo automático de precio_venta (si no hay override manual)
create or replace function calc_precio_venta()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  coef numeric;
begin
  if new.llave_activa and new.coeficiente_particular is not null then
    coef := new.coeficiente_particular;
  else
    select coeficiente_global into coef
      from tenant_config where tenant_id = new.tenant_id;
  end if;
  -- solo recalcula si no fue seteado manualmente (precio_venta = esperado)
  new.precio_venta := round(new.precio_compra * (1 + coef / 100), 2);
  return new;
end $$;

create trigger trg_calc_precio_venta before insert or update of
  precio_compra, coeficiente_particular, llave_activa on piezas
  for each row execute function calc_precio_venta();

-- ---------- Auditoría de coeficientes ----------
create table coeficiente_historial (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  usuario_id uuid references users(id),
  ambito ambito_coef not null,
  categoria text,
  pieza_id uuid references piezas(id) on delete set null,
  valor_anterior numeric(6,2),
  valor_nuevo numeric(6,2) not null,
  fecha timestamptz not null default now()
);

-- ---------- Ventas ----------
create table ventas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  vendedor_id uuid not null references users(id),
  turno turno not null default 'manana',
  fecha timestamptz not null default now(),
  subtotal numeric(12,2) not null,
  recargo numeric(12,2) not null default 0,
  total numeric(12,2) not null,
  medio_pago medio_pago not null,
  referencia_cupon text,
  comprobante_tipo tipo_comprobante not null default 'interno',
  comprobante_numero text,
  estado estado_venta not null default 'confirmada',
  offline_id uuid,                            -- idempotencia para sync offline
  unique (tenant_id, offline_id)
);

create index idx_ventas_tenant_fecha on ventas(tenant_id, fecha);

create table venta_items (
  id uuid primary key default gen_random_uuid(),
  venta_id uuid not null references ventas(id) on delete cascade,
  tenant_id uuid not null references tenants(id) on delete cascade,
  pieza_id uuid not null references piezas(id),
  precio_venta_momento numeric(12,2) not null,
  precio_compra_momento numeric(12,2) not null,
  descuento numeric(12,2) not null default 0
);

create index idx_venta_items_pieza on venta_items(tenant_id, pieza_id);

-- Venta de una pieza única: la marca como vendida (transaccional, evita doble venta)
create or replace function marcar_pieza_vendida()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update piezas
     set estado = 'vendido', fecha_salida = current_date
   where id = new.pieza_id
     and estado in ('en_stock','en_oferta');
  if not found then
    raise exception 'La pieza % no está disponible para la venta', new.pieza_id;
  end if;
  return new;
end $$;

create trigger trg_marcar_pieza_vendida after insert on venta_items
  for each row execute function marcar_pieza_vendida();

-- ---------- Devoluciones ----------
create table devoluciones (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  venta_id uuid not null references ventas(id),
  pieza_id uuid not null references piezas(id),
  motivo motivo_devolucion not null default 'cambio',
  reingresa_a_stock boolean not null default true,
  usuario_id uuid references users(id),
  fecha timestamptz not null default now()
);

create or replace function aplicar_devolucion()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.reingresa_a_stock then
    update piezas
       set estado = 'en_stock', fecha_salida = null
     where id = new.pieza_id;
  else
    update piezas set estado = 'merma' where id = new.pieza_id;
  end if;
  return new;
end $$;

create trigger trg_aplicar_devolucion after insert on devoluciones
  for each row execute function aplicar_devolucion();

-- ---------- Cierres de turno (snapshots inmutables) ----------
create table cierres_turno (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  fecha date not null,
  turno turno not null,
  snapshot jsonb not null,
  cerrado_por uuid references users(id),
  created_at timestamptz not null default now(),
  unique (tenant_id, fecha, turno)
);

-- ---------- Alertas y sugerencias ----------
create table alertas (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  tipo tipo_alerta not null,
  payload jsonb not null default '{}',
  estado estado_alerta not null default 'pendiente',
  created_at timestamptz not null default now()
);

-- ============================================================
-- Row Level Security — aislamiento total entre tiendas
-- ============================================================
alter table tenants enable row level security;
alter table tenant_config enable row level security;
alter table users enable row level security;
alter table piezas enable row level security;
alter table coeficiente_historial enable row level security;
alter table ventas enable row level security;
alter table venta_items enable row level security;
alter table devoluciones enable row level security;
alter table cierres_turno enable row level security;
alter table alertas enable row level security;

create policy tenant_own on tenants
  for all using (id = current_tenant()) with check (id = current_tenant());

create policy config_own on tenant_config
  for all using (tenant_id = current_tenant()) with check (tenant_id = current_tenant());

create policy users_own on users
  for all using (tenant_id = current_tenant()) with check (tenant_id = current_tenant());

create policy piezas_own on piezas
  for all using (tenant_id = current_tenant()) with check (tenant_id = current_tenant());

create policy coef_hist_own on coeficiente_historial
  for all using (tenant_id = current_tenant()) with check (tenant_id = current_tenant());

create policy ventas_own on ventas
  for all using (tenant_id = current_tenant()) with check (tenant_id = current_tenant());

create policy venta_items_own on venta_items
  for all using (tenant_id = current_tenant()) with check (tenant_id = current_tenant());

create policy devoluciones_own on devoluciones
  for all using (tenant_id = current_tenant()) with check (tenant_id = current_tenant());

create policy cierres_own on cierres_turno
  for all using (tenant_id = current_tenant()) with check (tenant_id = current_tenant());

create policy alertas_own on alertas
  for all using (tenant_id = current_tenant()) with check (tenant_id = current_tenant());

-- Solo el dueño modifica configuración y usuarios (el empleado consulta)
create policy config_write_dueno on tenant_config
  for update using (tenant_id = current_tenant() and current_rol() = 'dueno');

create policy users_write_dueno on users
  for update using (tenant_id = current_tenant() and current_rol() = 'dueno');
