# StockApp — Gestión para tiendas de indumentaria (SaaS multi-tenant)

App web instalable (PWA) para control de stock, ventas, reportes, alertas y
fiscalidad. Una sola aplicación para todas las tiendas; cada tienda vive en su
propio mundo (datos aislados por tenant).

## Stack

- **Frontend:** Next.js 15 (App Router) + TypeScript + Tailwind CSS → PWA responsive
- **Backend/DB:** Supabase (PostgreSQL + Auth + Storage + Realtime)
- **Seguridad:** Row Level Security multi-tenant en todas las tablas
- **Plan de producto:** ver `../PLAN.md`, `../ESQUEMA-DATOS.md`, `../WIREFRAMES.md`

## Puesta en marcha (desarrollo)

1. Crear proyecto en [supabase.com](https://supabase.com) (plan gratis sirve para desarrollo).
2. En el SQL Editor, ejecutar `supabase/migrations/0001_init.sql`.
3. Copiar `.env.example` → `.env.local` con las claves del proyecto (Settings → API).
4. En Authentication → Email Templates, personalizar el email de confirmación
   con el botón que apunta a la app (`{{ .ConfirmationURL }}`).
5. Instalar y arrancar:

```bash
npm install
npm run dev
```

Abrir http://localhost:3000

## Estructura

```
app/
  page.tsx            Landing pública
  registro/           Alta de tienda (tenant + dueño + email confirmación)
  login/              Inicio de sesión
  onboarding/         Wizard: datos del titular y del local
  app/                Zona privada (sidebar + módulos)
    ingreso/          Fase 2 — alta por foto
    stock/            Fase 2 — stock existente
    ventas/           Fase 3 — POS
    devoluciones/     Fase 4
    reportes/         Fase 5
    empleados/        Gestión de empleados (solo dueño)
    configuración/    Fase 6–8
  api/
    register/         Registro de tienda
    employees/        Alta/listado de empleados
lib/
  supabase/           Clientes browser/server/admin
  types.ts            Tipos del dominio
supabase/migrations/  Esquema SQL (multi-tenant + RLS)
```

## Roles

- **Dueño/Admin:** todo, incluido fiscalidad, precios, empleados y configuración.
- **Empleado:** ingreso de mercadería, stock, ventas y devoluciones.

## Roadmap

Fases 1–10 según `../PLAN.md`. Estado actual: **Fase 1 parcial**.

Hay pantallas de registro, login y onboarding, alta de empleados y el esquema
multi-tenant. La fase no está cerrada: el aislamiento al escribir sigue
pendiente, no hay cierre de sesión y el alta no envía el correo de
confirmación. El detalle está en `../CONTINUIDAD.md`.
