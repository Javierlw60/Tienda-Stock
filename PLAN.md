# PLAN DE EJECUCIÓN — Sistema de Gestión para Tienda de Indumentaria (Multi-Tenant)

> Versión: 1.0 (borrador de arquitectura y roadmap)
> Fecha: 2026-11-29
> Estado: a confirmar con el dueño del proyecto (ver "Decisiones Abiertas")

---

## 1. VISIÓN DEL PRODUCTO

App SaaS multi-tenant, instalable (PWA) en PC / tablet / celular, 100% responsive y
sincronizada en la nube en tiempo real. Una sola aplicación para todas las tiendas,
pero cada tienda vive en su propio mundo: datos, stock, empleados y reportes
aislados por tenant (local).

Módulos principales:
1. Registro de tienda + onboarding + confirmación por email
2. Perfil del titular / datos del local
3. Gestión de empleados (roles y permisos)
4. Ingreso de mercadería por foto + nombre genérico (motor de identificación visual)
5. Stock con numeración automática desde el artículo #1000
6. Coeficientes de venta: global + particular con "llave" de bloqueo
7. Punto de venta (POS) con identificación por foto y cobro (recargos por medio de pago)
8. Devoluciones y reingreso a stock
9. Reportes: turnos, días, vendedores, semanal/mensual, balances de ganancias, gráficos
10. Exposición de ventas: ranking de artículos más vendidos
11. Alertas: artículos con exceso de días en tienda (umbral configurable)
12. Sugerencias de compra: semanales y estacionales (anticipación configurable)
13. Libros fiscales: IVA, Ingresos Brutos, impuestos municipales + alerta mensual configurable
14. Facturación electrónica ARCA (AFIP): comprobantes A / B / C según condición fiscal

---

## 2. MEJORAS PROPUESTAS (sobre el planteo original)

### 2.1 Identificación de artículos por foto — motor híbrido
Problema: "algoritmos que no mezclen artículos" es el corazón del sistema y también
el punto de mayor riesgo técnico. Una sola tecnología no alcanza.

Solución propuesta (híbrida, escalable):
- **Nivel 1 — Hash perceptual (pHash/dHash):** comparación instantánea y barata de la
  foto contra las fotos del catálogo de ESA tienda. Detecta "misma prenda, misma foto".
- **Nivel 2 — Embeddings visuales (modelo liviano tipo MobileNet/CLIP):** vector de
  características por foto; similitud coseno contra el catálogo. Detecta "misma prenda,
  foto distinta (otro ángulo/luz)".
- **Nivel 3 — Fallback humano:** si la confianza < umbral, la app muestra las 3 fotos
  más parecidas y el operador elige o da de alta un artículo nuevo. Nunca bloquea la
  operación; el humano siempre puede confirmar.
- **Refuerzo opcional — etiqueta imprimible:** en su momento se dejó para más
  adelante porque el local no tenía impresora. La Fase 4.1 lo retomó con Code 128
  sobre el código interno de cada unidad. No se inventan códigos EAN.

### 2.2 Modelo de datos: UNIDAD INDIVIDUAL (decidido)
- **Pieza única = unidad:** cada prenda es distinta → cada pieza tiene su propio código
  (#1000, #1001, …), su foto, talle/color, precio de compra y precio de venta.
- El nombre genérico (remeras, shorts, pantalones…) funciona como **categoría** que
  agrupa piezas, no como SKU con cantidad.
- Si alguna vez llega un lote de piezas idénticas (mismo modelo repetido), se permite
  agruparlas como "unidades iguales" (cantidad > 1) sin romper el modelo.
- Beneficio: la identificación por foto se resuelve por **pieza exacta** (match 1:1 con
  la foto del alta), lo que simplifica y hace más preciso el motor visual.
- Numeración: correlativa automática desde 1000, formato `#1000`, `#1001`, …
  (ampliable a prefijo por categoría: `REM-1000`, `PAN-1042`).

### 2.3 Coeficientes de precios
- **Coeficiente global** (ej. 100% → precio venta = precio compra × 2) configurable
  por el dueño; afecta a todo el stock al confirmar (con vista previa del impacto).
- **Coeficiente particular por artículo**, con **llave de bloqueo**: si está activada,
  el artículo queda inmune al coeficiente global.
- Mejora sugerida: coeficientes también **por categoría** (remeras 100%, accesorios
  150%, etc.) — punto medio entre global y particular.
- Mejora sugerida: aclarar y mostrar siempre en UI la diferencia entre **recargo
  (markup)** y **margen de ganancia**. Ej.: compra $2.000 → coef. 100% → venta $4.000
  = margen real 50%. La app debe mostrar ambos números para evitar confusiones.
- Mejora sugerida: historial de cambios de coeficiente (auditoría: quién, cuándo, de
  qué valor a qué valor).

### 2.4 POS y medios de pago
- Foto del artículo → identificación automática → precio de venta resuelto.
- Medios de pago configurables con recargo propio:
  - Efectivo: 0% (o descuento configurable)
  - Débito: 0%
  - Crédito: +10% (modificable por el dueño; sugerimos por medio de tarjeta si hace falta)
  - Transferencia (Alias Mercado Pago / CVU): 0% o con descuento para incentivar
  - Billeteras virtuales (Mercado Pago, Personal Pay, etc.): recargo configurable
- **POSnet Mercado Pago:** se registra el pago en la app y se marca contra el POSnet
  físico (integración directa con lectores MP vía API oficial solo si el cliente tiene
  credenciales de desarrollador MP; si no, registro manual + referencia de cupón).
- Cola offline: si se cae internet, la venta se guarda local y se sincroniza al volver
  (crítico para no frenar ventas).

### 2.5 Facturación ARCA (ex-AFIP)
- Requiere: CUIT, condición fiscal (Monotributo / Responsable Inscripto / Exento),
  certificados digitales (CRT) y acceso a los Web Services de ARCA (WSAA/WSFE).
- **Estrategia por fases:** primero facturación interna / remito con formato fiscal
  (Fase 8a) y luego integración real con ARCA (Fase 8b) detrás de un adaptador
  (`InvoiceProvider`) para poder cambiar de proveedor o facturador si hace falta.
- **Soporte dual (decidido):** Monotributo → tipo C; Responsable Inscripto → A/B según
  el comprador (CUIT/DNI del consumidor final).
- **Activación manual (decidido):** el módulo de facturación nace desactivado; el dueño
  lo activa cuando quiera desde Configuración. Sin activación, las ventas generan
  comprobante interno válido y todo lo demás (stock, reportes, fiscal) funciona igual.

### 2.6 Fiscalidad (IVA, IIBB, municipales)
- Libro de IVA Compras / Ventas, IIBB (según jurisdicción), impuesto municipal.
- **Ecuación del IVA:** débito fiscal (ventas) − crédito fiscal (compras) = posición
  mensual. La app muestra el saldo y sugiere: "si comprás mercadería ahora, bajás el
  IVA a pagar en $X".
- Alerta mensual el día 25 (fecha configurable por el dueño) con el resumen fiscal.
- **Mejora:** cuadros de "punto de equilibrio fiscal" — cuánto conviene comprar antes
  del cierre según el objetivo de IVA.

### 2.7 Reportes y analítica
- Cierre de turno (mañana / tarde): snapshot guardado e inmutable (histórico consultable).
- Dimensiones: por turno, por vendedor, por día, semana, mes, categoría, medio de pago.
- Balance: Σ(precio venta) − Σ(precio compra) = ganancia bruta (por período y por artículo).
- Gráficos de barras: ventas, ganancias y pérdidas (artículos vendidos por debajo del
  costo o con mermas/devoluciones).
- Ranking "más vendidos → menos vendidos" con precios de compra y venta.
- Exportación CSV/PDF de todos los reportes (para el contador).

### 2.8 Alertas y sugerencias (IA sobre histórico)
- **Alerta de stock lento:** artículo con > N días en tienda sin venta (N configurable:
  15, 20, 30…). Opciones: liquidar, promocionar o devolver al proveedor.
- **Sugerencia semanal de reposición:** cruza ventas semanales × stock actual; sugiere
  "comprar X unidades de remeras / shorts" para reforzar los artículos más vendidos.
- **Sugerencia estacional:** detecta picos históricos por categoría/estación (verano:
  shorts, tops, biquinis; invierno: sweaters, camperas, poleras) y avisa N semanas
  antes de la fecha detectada (anticipación configurable, default 2 semanas).
- **Mejora:** semáforo de stock (rojo/amarillo/verde) por artículo según rotación.

### 2.9 Multi-tenant y seguridad
- Un solo deploy, datos aislados por `tenant_id` con Row Level Security en base de datos.
- Registro de tienda → email de confirmación → botón → onboarding (datos del titular +
  datos del local) → alta de empleados.
- Roles: **Dueño/Admin** (todo: fiscal, precios, empleados, coeficientes), **Empleado**
  (ingreso de mercadería, stock, ventas, devoluciones — sin datos fiscales ni
  configuración sensible).
- Auditoría de acciones críticas (cambios de precio, anulaciones, devoluciones).
- Backups automáticos diarios; exportación total de datos del tenant.

### 2.10 Producto "vendible"
- PWA instalable: se "descarga" desde el navegador en cualquier dispositivo (icono
  propio, pantalla completa, look nativo) sin pasar por stores. Si después se necesita
  publicar en App Store / Play Store, se envuelve con Capacitor sin reescribir.
- Marca blanca: cada tienda ve su nombre, logo y colores.
- Onboarding guiado: "cargá tu primera prenda" con checklist de activación.

---

## 3. STACK TECNOLÓGICO PROPUESTO

| Capa | Tecnología | Por qué |
|---|---|---|
| Frontend | PWA con React + Vite (o Next.js) + TailwindCSS | Responsive total, instalable, rápido de iterar |
| Estado/sync | TanStack Query + Supabase Realtime (o WebSocket propio) | Multi-dispositivo en vivo |
| Backend | Node.js (NestJS) o Supabase (Postgres + RLS + Auth + Storage) | Multi-tenant seguro y rápido de construir |
| Base de datos | PostgreSQL | Integridad transaccional (stock = dinero), reporting potente |
| Storage de imágenes | Supabase Storage / S3 compatible | Fotos de artículos |
| Identificación visual | pHash (cliente) + embeddings (servidor, ONNX Runtime) | Híbrido, barato y preciso |
| Auth | Supabase Auth / JWT + verificación de email | Multi-tenant con roles |
| Gráficos | Recharts / Chart.js | Barras de ventas, ganancias, pérdidas |
| ARCA | Adaptador WSAA/WSFE (pyafipws o implementación Node) | Facturación electrónica |
| Deploy | Vercel/Railway/Fly.io + dominio por SaaS | Escalable, costos bajos al inicio |

Dominio comercial elegido: `tiendas-stock.com.ar`. La activación queda pendiente
de confirmación. Desde este repositorio no se compra ni se apunta el dominio.

*Nota: la decisión final Supabase vs backend propio NestJS+Postgres se toma en la
Fase 0 según presupuesto y necesidad de lógica fiscal compleja.*

---

## 4. FASES DE EJECUCIÓN (orden de trabajo)

### FASE 0 — Discovery y decisiones (3–5 días)
- Confirmar decisiones abiertas (ver sección 6).
- Definir stack definitivo, dominio, proveedor de email transaccional.
- Wireframes de baja fidelidad de las 10 pantallas principales.
- Criterios de aceptación por módulo.
- **Entregable:** documento de alcance + wireframes + stack cerrado.

### FASE 1 — Fundación multi-tenant (1–2 semanas)
- Infra: repo, entornos (dev/staging/prod), CI/CD, base Postgres.
- Esquema de datos multi-tenant con RLS (`tenants`, `users`, `employees`, `stores`).
- Registro de tienda + email de confirmación + login (dueño).
- Onboarding: datos del titular (NOMBRE APELLIDO, NOMBRE DEL LOCAL, DIRECCIÓN/LOCALIDAD,
  CUIT, TELÉFONO) y datos del local.
- Alta/baja de empleados con roles y permisos.
- **QA:** 2 tenants de prueba no se ven entre sí; el empleado no ve datos fiscales.

### FASE 2 — Inventario inteligente
Referencia estética: Style at Scale / Browns, de Cyberbells. El ingreso, el
inventario y las fotos se construyen en `trabajo/02-inventario`. El motor visual
sigue en la rama independiente de MiMo y todavía no se integra.

- Priorizar fotografías naturales de las prendas, fichas, filtros, vista fotográfica y vista de tabla.
- Alta de artículo: foto + nombre genérico + categoría.
- Numeración automática desde #1000, ya preparada con un contador por tienda.
- Motor de identificación visual (Nivel 1 + 2 + fallback humano), en una rama independiente.
- Variantes (talle/color) y cantidad por SKU.
- Precio de compra + coeficiente global, con preview de impacto.
- Coeficiente particular por artículo + llave de bloqueo.
- Opcional: generación de QR o etiqueta imprimible.
- **QA:** dos fotos distintas de la misma prenda se vinculan al mismo artículo;
  prendas parecidas (remera verde vs azul) no se mezclan.

### FASE 2B — Vidriera digital inteligente
La primera versión, 2B.1, está en la rama `trabajo/02b1-vidriera-digital`.
Los ajustes de uso y de la ficha, 2B.1.1, están en
`trabajo/02b1-1-ajustes-vidriera`. Reutiliza el inventario, publica en
`/tienda/[slug]` sin cuenta de Tienda-Stock y no descuenta stock ni vende.
Quedan para una etapa posterior la API de WhatsApp Business, los avisos
automáticos, las plantillas de Meta, las alertas de reposición y las
estadísticas de demanda.

- Una sola carga de mercadería.
- Activar la vidriera no publica sola los productos. El dueño elige cuáles
  pasan a `listo`; un ingreso nuevo permanece en borrador hasta esa decisión.
- El dueño puede publicar u ocultar varios a la vez, destacar y ordenar.
- Precio y disponibilidad se sincronizan solos.
- Estados previstos: agotado, últimas unidades y próximamente.
- Fecha estimada de reposición.
- Avisos automáticos por WhatsApp.
- Estadísticas de demanda insatisfecha, calculadas con consultas reales.
- Cada comercio vincula su propio WhatsApp Business, separado del resto.
- **QA previsto:** un visitante ve solo el catálogo de una tienda; un aviso no
  revela costos, márgenes, empleados ni datos fiscales.

### FASE 2C — Integración con Portal Digital
Tienda-Stock es la fuente principal del inventario. No se modifica Portal Digital
desde este repositorio. Portal Digital tendrá su propio roadmap de restyling,
con referencia visual Sellzy Fashion Multivendor eCommerce.

- El comerciante puede vincular, si quiere, su cuenta de Portal Digital.
- La mercadería autorizada se publica en esa plataforma sin una carga aparte.
- Se sincroniza solo lo comercial autorizado: fotografías, nombre, descripción,
  precio de venta, talles, colores, disponibilidad y estado de publicación.
- Las bases quedan independientes y se hablan por una API segura.
- La suscripción comercial de Portal Digital se contempla aparte.
- No se comparten costos, márgenes, empleados ni datos fiscales.

### FASE 3 — POS y ventas (2 semanas)
La primera versión operativa está en `trabajo/03-ventas-caja`. Confirma la
venta en una transacción, descuenta la unidad física y lleva una caja por
comercio. Quedan para después la cola offline, los recargos por medio de pago,
el cupón de POS, las devoluciones, la facturación fiscal y las pasarelas.

- Pantalla de venta: foto → identificación → precio automático.
- Selección de medio de pago con recargo configurable (débito 0%, crédito +10%,
  transferencia/Alias, billeteras virtuales, efectivo). Registro POSnet MP.
- Confirmación de pago → descuento automático de stock + sync a la nube.
- Historial de ventas del día por dispositivo/turno.
- Modo offline con cola de sincronización.
- **QA:** venta simultánea desde 2 dispositivos sin corromper stock (concurrencia).

### FASE 4.1 — Etiquetas y códigos de barras
Implementada en `trabajo/04-1-etiquetas-codigos-barras`, desde el commit
`5025e7c`. No reemplaza las devoluciones.

- Cada unidad física conserva su código. El código de barras es Code 128, juego B, y se dibuja en el navegador.
- La sección Etiquetas filtra por código, modelo, categoría, talle, color, fecha de ingreso y lote. Permite impresión individual, múltiple, por lote y reimpresión, con vista previa.
- Formatos iniciales: 50 × 30 mm, 60 × 40 mm, 40 × 60 mm y hoja A4. Ancho, alto, margen y separación son configurables.
- La impresión usa el diálogo del navegador, sirve para PDF y para la impresora térmica con su controlador, y no modifica el stock.
- La lectura acepta un escáner que escribe como teclado, la cámara del navegador o el ingreso manual.
- En inventario, el código abre la ficha de esa unidad. En ventas, agrega esa unidad al carrito. El stock se descuenta solo al confirmar la venta.

### FASE 4 — Devoluciones y reingreso (3–5 días)
- Pantarga de devolución: buscar venta → devolver total/parcial → reingreso a stock.
- Motivos de devolución (defecto, cambio, error de carga) para reportes de pérdidas.
- Auditoría de cada devolución.

### FASE 5 — Reportes y tablero (2 semanas)
- Cierre de turnos (mañana/tarde) con snapshot histórico inmutable.
- Reportes: por turno, por vendedor, diario, semanal, mensual.
- Balance ganancias (venta − compra) por período y por artículo.
- Gráficos de barras: ventas, ganancias, pérdidas.
- Exposición de ventas: tabla ranking más vendidos → menos vendidos con precios.
- Exportación CSV/PDF.
- **QA:** cuadre de totales entre reportes (cierre de turno = suma de ventas del turno).

### FASE 6 — Alertas y sugerencias (1–2 semanas)
- Alerta de artículos con > N días en tienda (umbral configurable por el dueño).
- Sugerencia semanal de compra (ventas × stock).
- Sugerencia estacional con anticipación configurable (default 2 semanas).
- Notificaciones in-app (+ email al dueño).

### FASE 7 — Fiscalidad (2 semanas)
- Libros de IVA (compras/ventas), IIBB, impuesto municipal configurable.
- Ecuación de IVA (débito − crédito) con recomendación de compra para optimizar.
- Alerta mensual configurable (default día 25).
- Exportación para el contador.

### FASE 8 — Facturación electrónica ARCA (2–3 semanas)
- Soporte dual desde el diseño: **Monotributo y Responsable Inscripto**.
- **Módulo de facturación desactivado por defecto**, con activación manual por el
  dueño cuando lo decida (interruptor en Configuración + wizard de configuración:
  condición fiscal, CUIT, puntos de venta, certificados).
- Reglas según condición:
  - Monotributo → comprobante **C** (sin desglose de IVA).
  - Responsable Inscripto → comprobante **A** (B2B, con IVA discriminado) o **B**
    (consumidor final), según condición del comprador.
  - Exento / CF → reglas de tipo de comprobante configurables.
- 8a: comprobante interno con formato fiscal (A/B/C según condición).
- 8b: integración WSAA/WSFE con certificados del cliente; CAE automático.
- Configuración de puntos de venta y numeración oficial.
- El resto de la app (stock, ventas, reportes) funciona **sin** facturación activada:
  la venta registra comprobante interno y, al activar ARCA, migra sin rehacer datos.

### FASE 9 — Pulido "vendible" (1–2 semanas)
- Diseño UI/UX nivel senior: design system propio, dark/light, microinteracciones.
- Performance (< 2s carga, fotos optimizadas), accesibilidad, i18n (es-AR).
- Seguridad: rate limiting, auditoría, backups, hardening.
- PWA instalable + marca blanca por tienda.
- Manual de usuario + onboarding guiado.

### FASE 10 — Piloto y venta (2–4 semanas)
- Piloto con 1 tienda real, recolección de feedback, ajustes.
- Landing page de producto + flujo de registro/confirmación.
- Pricing y modelo de negocio (suscripción mensual por tienda recomendado).
- Checklist de soporte y operación.

**Duración estimada total: 14–20 semanas** según respuestas de la sección 6 y
cantidad de recursos asignados.

---

## 5. BUENAS PRÁCTICAS DE PROGRAMACIÓN (a aplicar desde el día 1)

1. **Git flow:** `main` protegida + `develop` + ramas por feature (`feat/pos-ventas`).
2. **Commits convencionales:** `feat:`, `fix:`, `chore:`, `docs:`.
3. **Tests:** unitarios (lógica de precios/stock/fiscal), integración (API), E2E
   (flujo venta → descuento stock → reporte). Cobertura mínima objetivo 70% en lógica
   crítica (precios, stock, impuestos = dinero).
4. **Tipado:** TypeScript en todo el stack; contratos de API tipados (OpenAPI).
5. **Migraciones de DB versionadas** (nada de cambios manuales en producción).
6. **Secrets:** jamás en el repo; variables de entorno + gestor de secretos.
7. **CI/CD:** lint + tests + build en cada PR; deploy automático a staging.
8. **Observabilidad:** logs estructurados, monitoreo de errores (Sentry), métricas de uso.
9. **Documentación viva:** README, ADRs (Architecture Decision Records) por decisión
   de arquitectura, y este PLAN.md actualizado en cada fase.
10. **Seguridad:** RLS multi-tenant, validación de inputs, HTTPS, least privilege,
    auditoría de acciones sensibles. Los datos de una tienda NUNCA deben ser
    consultables por otra.
11. **Código:** funciones pequeñas, separación por módulos (dominio/infra/UI),
    code review en cada PR, sin TODOs mágicos sin issue asociada.
12. **Backup y migración:** estrategia de backup diario + restore probado.

---

## 6. DECISIONES ABIERTAS (a confirmar)

| # | Pregunta | Impacto |
|---|---|---|
| 1 | ¿Presupuesto y fecha objetivo? | Alcance y equipo |
| 2 | ~~Facturación ARCA~~ → **RESUELTA:** soporte dual Monotributo + RI, activación manual por el usuario. Falta definir: ¿activación en fase 8 o desde el día 1? | Fase 8 |
| 3 | ~~Condición fiscal~~ → **RESUELTA:** configurable por tienda (Monotributo / RI / Exento). | Tipos de comprobante |
| 4 | ~~Trazabilidad~~ → **RESUELTA:** cada pieza es distinta → modelo por **unidad individual** (código propio, talle/color, foto). | Modelo de datos |
| 5 | ~~QR/impresora~~ → **RESUELTA:** sin impresora en el local → sin etiquetas; identificación solo por foto (queda el QR como opción futura si algún cliente tiene impresora). | Módulo etiquetas |
| 6 | ~~Conectividad~~ → **RESUELTA:** diseño para el mejor escenario → **modo offline-first con cola de sincronización** (funciona aunque se caiga internet). | Arquitectura POS |
| 7 | ~~Mercado Pago~~ → **RESUELTA:** POSnet comprado por separado, sin API → **registro manual del pago** en la app con referencia de cupón. | Fase 3 |
| 8 | ~~Vendedores simultáneos~~ → **RESUELTA:** sí, varios vendedores cobrando a la vez (multi-dispositivo, stock transaccional con locks). |
| 11 | ~~Escala~~ → **RESUELTA:** ~100 tiendas-cliente → dimensionado para 100 tenants (SaaS único, sin reescalar de golpe). |
| 12 | ~~Exportación contable~~ → pendiente menor; se incluye CSV/PDF en Fase 5 y export fiscal en Fase 7. |
| 13 | ~~Plazo~~ → **RESUELTO:** lo antes posible → prioridad a fases 1–5 (core operativo), fiscal/ARCA después. |
| 9 | ~~Inflación/precios~~ → **RESUELTA + APROBADA:** rotación rápida (semanas; lo que no rota se liquida en ofertas) → sin ajuste automático por inflación; **módulo de ofertas/liquidación aprobado** (descuentos por pieza/categoría con fecha, vinculado a alerta de stock lento). | Modelo precios |
| 10 | ~~Hosting/modelo~~ → **RESUELTA:** **Opción A — SaaS multi-tenant único**, suscripción mensual por tienda, datos aislados por tenant. | Operación |
| 11 | ~~Cantidad de tiendas~~ → **RESUELTA:** ~100. | Escalado y costos |
| 12 | ¿Necesita exportación contable (AFIP, Excel para contador) desde el inicio? | Fase 7 |

---

## 7. MATRIZ DE ROLES

| Pantalla / Acción | Dueño/Admin | Empleado |
|---|---|---|
| Registro y onboarding | ✅ | ❌ |
| Perfil titular / datos del local | ✅ (ver/editar) | ❌ |
| Alta/baja de empleados | ✅ | ❌ |
| Ingreso de mercadería | ✅ | ✅ |
| Stock existente | ✅ | ✅ |
| Ventas (POS) | ✅ | ✅ |
| Devoluciones y reingreso | ✅ | ✅ |
| Coeficientes (global/particular/llave) | ✅ | ❌ |
| Reportes y balances | ✅ | ❌ (o solo su propio desempeño) |
| Alertas y sugerencias | ✅ | ❌ |
| Fiscalidad (IVA/IIBB/municipal) | ✅ | ❌ |
| Facturación ARCA | ✅ | ✅ (emitir) / ❌ (config) |
| Configuración general | ✅ | ❌ |

---

## 8. ESTADO AL CIERRE DEL 29/12/2026

La rama de trabajo es `trabajo/04-devoluciones-reingreso`. El punto
funcional es `7e6a62c`. `main` sigue en `141be2b`.

La Fase 4, devoluciones y reingreso, quedó implementada en esa rama. El
detalle está en `DEVOLUCIONES.md` y en `CONTINUIDAD.md`.

La Fase 5 de este plan sigue siendo reportes y tablero: cierre de turnos,
reportes, balance, gráficos, ranking y exportación CSV/PDF. Este plan no
define una Fase 5.2. No se inicia Reportes sin autorización.

La próxima jornada empieza por reanudar el laboratorio, un ajuste menor
de sensibilidad del deslizador y las pruebas físicas pendientes de
devoluciones. Esas pruebas no se ejecutaron el 29/12/2026.

Siguen pendientes la impresión física, la calibración y el aprovechamiento
de hojas parcialmente utilizadas.
