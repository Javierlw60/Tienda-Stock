# WIREFRAMES — Fase 0 (baja fidelidad)

> 12 pantallas principales. Boceto de estructura y flujo, no diseño final.
> El diseño visual "super senior" se define en Fase 9 sobre esta estructura.
> Todas las pantallas: layout responsive (mobile-first, sidebar colapsable en tablet/PC).

---

## 0. Registro + Confirmación + Onboarding

```
┌──────────────────────────────────────────┐
│  [Logo App]            ¿Ya tenés cuenta? │
│                                          │
│   Registrá tu tienda                     │
│   ─ Nombre del local                     │
│   ─ Email                                │
│   ─ Contraseña                           │
│   [ CREAR CUENTA ]                       │
│                                          │
│   ✓ Email de confirmación → botón        │
│     "Ir a mi tienda"                     │
└──────────────────────────────────────────┘
```
- Post-confirmación → wizard de onboarding (4 pasos):
  1. Datos del titular: NOMBRE APELLIDO · NOMBRE DEL LOCAL · DIRECCIÓN/LOCALIDAD · CUIT · TELÉFONO
  2. Condición fiscal (Monotributo / RI / Exento) + facturación ARCA: desactivada (se activa después)
  3. Coeficiente global de venta + recargos por medio de pago (defaults sugeridos)
  4. "Cargá tu primera prenda" (atajo al alta por foto) + checklist de activación

---

## 1. Perfil del Titular / Datos del Local

```
┌─ Sidebar ─┐  ┌────────────────────────────────────┐
│ Dashboard │  │ Perfil del Titular                 │
│ Stock     │  │ Nombre y Apellido    [__________]  │
│ Ventas    │  │ Nombre del Local     [__________]  │
│ Reportes  │  │ Dirección/Localidad  [__________]  │
│ Devoluc.  │  │ CUIT                 [__________]  │
│ Alertas   │  │ Teléfono             [__________]  │
│ Fiscal    │  │ Condición fiscal     [Monotrib ▼]  │
│ Ajustes   │  │ Logo   [subir]                     │
│ [Cerrar]  │  │ [ GUARDAR CAMBIOS ]                │
└───────────┘  └────────────────────────────────────┘
```

---

## 2. Empleados (solo Dueño/Admin)

```
  Empleados de [Nombre del Local]     [+ ALTA EMPLEADO]
  ┌───────────────────────────────────────────────┐
  │ Nombre      Email              Rol     Estado │
  │ M. Pérez    mp@local.com       Empleado  [on] │
  │ J. Gómez    jg@local.com       Empleado  [on] │
  │ A. Díaz     ad@local.com       Empleado [off] │
  └───────────────────────────────────────────────┘
  - Alta: nombre, email, contraseña temporal, rol (empleado)
  - El empleado recibe email de acceso. Se puede desactivar sin borrar.
```

---

## 3. Ingreso de Mercadería (alta por foto) ★ pantalla clave

```
┌──────────────────────────────────────────────────┐
│  INGRESO DE MERCADERÍA                           │
│                                                  │
│  ┌──────────────┐   Categoría    [Remeras    ▼]  │
│  │              │   Nombre       [remera verde ] │
│  │   [ FOTO ]   │   Talle        [M          ▼]  │
│  │   sacar /    │   Color        [verde       ]  │
│  │   subir      │   Precio compra [$ 2.000    ]  │
│  │              │   Coef. global  100% (vigente) │
│  └──────────────┘   Precio venta  $ 4.000 (auto) │
│   [📸 CÁMARA]    ┌─────────────────────────────┐ │
│                  │ ¿Es esta prenda?  (top 3)   │ │
│  ✅ Match #1023  │ [#1023] [#1045] [#1002]     │ │
│  ⚠️ Sin match →  │ Es nueva → #1046            │ │
│    alta nueva    └─────────────────────────────┘ │
│                  [ GUARDAR Y SIGUIENTE ]          │
└──────────────────────────────────────────────────┘
```
- Flujo: foto → motor visual (hash + embedding) → ¿match? → vincula o crea código nuevo (#1000+).
- Confianza baja → muestra 3 fotos parecidas para confirmación humana (nunca bloquea).
- Panel de coeficiente: toggle "🔒 Llave" → coeficiente particular, inmune al global.

---

## 4. Stock Existente

```
  Stock — 148 piezas            [🔍 buscar] [Filtros ▼] [Ver: cuadrícula|lista]
  ┌───────┬───────────────┬────────┬───────┬──────────┬──────────┐
  │ Foto  │ Artículo      │ Talle  │ Compra│ Venta    │ Estado   │
  ├───────┼───────────────┼────────┼───────┼──────────┼──────────┤
  │ [img] │ #1023 remera  │ M      │ $2.000│ $4.000   │ En stock │
  │ [img] │ #1024 short   │ S      │ $3.500│ $7.000🔒 │ En stock │
  │ [img] │ #1025 top     │ XS     │ $1.800│ $3.200   │ ⚠️ 32 días│
  └───────┴───────────────┴────────┴───────┴──────────┴──────────┘
  🔒 = llave activa   ⚠️ = semáforo rojo (stock lento)
  - Click en pieza → ficha completa (foto grande, historial, editar precio/llave)
```

---

## 5. POS / Ventas ★ pantalla clave

```
┌──────────────────────────────────────────────────┐
│  VENTA — Vendedor: M. Pérez — Turno: Mañana      │
│  ┌──────────────┐                                │
│  │ [📸 FOTO DEL │  → identificado:               │
│  │   ARTÍCULO]  │  #1023 remera verde — $4.000   │
│  └──────────────┘  [AGREGAR A LA VENTA]           │
│                                                  │
│  Venta actual:                                   │
│   #1023 remera verde .......... $4.000           │
│   #1046 short jean ............ $7.000           │
│   Subtotal .......... $11.000                    │
│   Medio de pago:                                 │
│   ( ) Efectivo  (•) Débito  ( ) Crédito +10%     │
│   ( ) Transferencia/Alias  ( ) Billetera virtual │
│   TOTAL .......... $11.000                       │
│   Referencia cupón POSnet [__________] (opcional)│
│  [ CONFIRMAR PAGO ✅ ]  [ Cancelar ]             │
└──────────────────────────────────────────────────┘
```
- Al confirmar: descuento automático de stock + sync a la nube (offline: cola de sync).
- Botón de acceso rápido a Devoluciones.

---

## 6. Devoluciones y Reingreso

```
  Devoluciones                    [🔍 buscar venta]
  Venta #V-0451 (29/11, M. Pérez)
   ┌─────────────────────────────────────────────┐
   │ [img] #1023 remera verde  $4.000 [DEVOLVER] │
   │ [img] #1046 short jean    $7.000 [DEVOLVER] │
   └─────────────────────────────────────────────┘
  Motivo: (•) Defecto  ( ) Cambio  ( ) Error de carga  ( ) Otro
  ☑ Reingresar a stock    [ CONFIRMAR DEVOLUCIÓN ]
```

---

## 7. Reportes y Tablero (cierres de turno)

```
  Reportes  [Hoy ▼] [Turno ▼] [Vendedor ▼]  [Exportar CSV/PDF]
  ┌────────────┬────────────┬────────────┬────────────┐
  │ Ventas     │ Ganancia   │ Piezas     │ Ticket prom│
  │ $ 482.000  │ $ 214.000  │ 63         │ $ 7.650    │
  └────────────┴────────────┴────────────┴────────────┘
  [ gráfico de barras: ventas por día/semana/mes ]
  [ gráfico: ganancias ]  [ gráfico: pérdidas/devoluciones ]

  Cierres de turno (histórico inmutable)
   29/11 Mañana — $231.000 — 31 piezas — vendedores: MP, JG  [ver]
   29/11 Tarde  — $251.000 — 32 piezas — vendedores: MP     [ver]
```
- Dimensiones: turno, día, semana, mes, vendedor, categoría, medio de pago.
- Balance: Σ venta − Σ compra = ganancia bruta.

---

## 8. Exposición de Ventas (ranking)

```
  Artículos más vendidos  [Período ▼] [Categoría ▼]
  ┌────┬─────────────────┬────────┬────────┬───────┬──────────┐
  │ #  │ Artículo        │ Compra │ Venta  │ Vend. │ Ganancia │
  ├────┼─────────────────┼────────┼────────┼───────┼──────────┤
  │ 1  │ #1023 remera v. │ $2.000 │ $4.000 │  18   │ $36.000  │
  │ 2  │ #1046 short jean│ $3.500 │ $7.000 │  12   │ $42.000  │
  │ .. │ ...             │        │        │       │          │
  │ 48 │ #1090 bufanda   │ $900   │ $1.800 │   1   │  $900    │
  └────┴─────────────────┴────────┴────────┴───────┴──────────┘
  (del más vendido al menos vendido)
```

---

## 9. Alertas y Sugerencias

```
  ┌─ 🔴 ALERTAS ──────────────────────────────────────┐
  │ #1025 top — 32 días en tienda sin vender          │
  │   [ Poner en oferta ] [ Ver pieza ] [ Descartar ] │
  │ 📅 Fiscal: día 25 — estado del IVA listo          │
  └───────────────────────────────────────────────────┘
  ┌─ 💡 SUGERENCIAS DE COMPRA ────────────────────────┐
  │ Semanal: remeras rotan 18/sem — stock: 4          │
  │   → Sugerido: comprar 12 remeras                  │
  │ Estacional (verano, en 2 semanas):                │
  │   → Picó la venta de shorts/tops/biquinis el año  │
  │     pasado → comprar anticipadamente              │
  │ [Configurar umbrales: 15 días / 2 semanas]        │
  └───────────────────────────────────────────────────┘
```

---

## 10. Fiscalidad (IVA, IIBB, municipales)

```
  Fiscal — Noviembre 2026          Alerta: día 25 (editable)
  ┌────────────────────────────────────────────────┐
  │ Débito fiscal (ventas) ............ $ 84.000    │
  │ Crédito fiscal (compras) .......... $ 51.000    │
  │ ─────────────────────────────────────────────── │
  │ IVA a pagar ...................... $ 33.000     │
  │ 💡 Si comprás ~$33.000 de mercadería antes del  │
  │    cierre, el IVA baja a $ 0                    │
  │ IIBB ............................ $ 12.400      │
  │ Municipal ....................... $ 3.200       │
  │ [ Libro IVA ] [ Libro IIBB ] [ Exportar ]      │
  └────────────────────────────────────────────────┘
```

---

## 11. Configuración (incluye activación de facturación ARCA)

```
  Configuración general
  ├─ Coeficiente global de venta      [100 %]  (preview de impacto)
  ├─ Recargos: débito 0% | crédito [10 %] | transf. [0 %] | billeteras [5 %]
  ├─ Alerta stock lento               [15 días]
  ├─ Anticipación estacional          [2 semanas]
  ├─ Día de alerta fiscal             [25]
  ├─ Ofertas y liquidaciones          [Configurar]
  └─ ⚙ Facturación electrónica ARCA  [ DESACTIVADA ]
        [ ACTIVAR ] → wizard: condición fiscal, CUIT, punto de venta,
                       certificados → habilita comprobantes A/B/C
```

---

## Notas responsive (todas las pantallas)

- **Celular:** bottom-bar de navegación (Stock · Venta · Cámara · Reportes · Menú);
  cámara a pantalla completa en alta y POS.
- **Tablet:** sidebar iconos + grillas de fotos a 2–3 columnas.
- **PC:** sidebar completo + tablas densas + atajos de teclado en POS (F2 cobrar, etc.).
- **Offline:** badge de estado de conexión; cola de sync visible en Ventas.
