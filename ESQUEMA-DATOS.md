# ESQUEMA DE DATOS — v1 (Fase 0, entregable inicial)

> Multi-tenant: TODAS las tablas llevan `tenant_id` con Row Level Security.
> Un tenant = una tienda = un cliente (1 tienda por cliente, domicilio propio).
> Estado del arte: piezas individuales, identificación por foto, offline-first.

---

## Núcleo de identidad y tienda

### `tenants` (la tienda)
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| nombre_local | text | |
| direccion / localidad | text | |
| cuit | text | único por tenant |
| telefono | text | |
| condicion_fiscal | enum | monotributo \| responsable_inscripto \| exento |
| logo_url | text | marca blanca |
| created_at | timestamptz | |

### `tenant_config` (configuración editable por el dueño)
| Campo | Tipo | Notas |
|---|---|---|
| tenant_id | uuid PK/FK | |
| coeficiente_global | numeric | ej. 100 = +100% (compra × 2) |
| recargo_credito | numeric | default 10% |
| recargo_debito / transferencia / billeteras / efectivo | numeric | configurables |
| dias_alerta_stock_lento | int | default 15 (editable: 20, 30, 40…) |
| semanas_anticipacion_estacional | int | default 2 |
| dia_alerta_fiscal | int | default 25 |
| facturacion_arca_activa | bool | default false (activación manual) |
| turnos | json | mañana / tarde (horarios) |

### `users` (dueño y empleados)
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| tenant_id | uuid FK | |
| email | text | login + verificación por email |
| password_hash | text | |
| nombre / apellido | text | |
| rol | enum | dueno \| empleado |
| activo | bool | |

---

## Mercadería

### `piezas` (una fila = una prenda física única)
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| tenant_id | uuid FK | |
| codigo | int/serial | correlativo desde 1000 (#1000, #1001…) |
| categoria | text | remeras, shorts, pantalones, tops, sweaters… |
| nombre_generico | text | texto libre del alta |
| foto_url | text | foto del alta (referencia para matching) |
| foto_hash | text | hash perceptual (Nivel 1) |
| foto_embedding | vector | embedding visual (Nivel 2) |
| talle / color | text | |
| grupo_modelo_id | uuid? | opcional: piezas idénticas (unidades iguales) |
| cantidad | int | default 1; >1 solo si es unidad repetida |
| precio_compra | numeric | |
| coeficiente_particular | numeric? | null = usar global |
| llave_activa | bool | true → inmune al coeficiente global |
| precio_venta | numeric | calculado; override manual posible |
| precio_oferta | numeric? | módulo de liquidaciones/ofertas |
| estado | enum | en_stock \| vendido \| devuelto \| en_oferta \| merma |
| fecha_ingreso | date | base de alertas de "días en tienda" |
| fecha_salida | date? | |
| notas | text | |

### `coeficiente_historial` (auditoría)
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| tenant_id | uuid FK | |
| usuario_id | uuid FK | quién |
| ambito | enum | global \| categoria \| pieza |
| valor_anterior / valor_nuevo | numeric | |
| fecha | timestamptz | |

---

## Ventas y devoluciones

### `ventas`
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| tenant_id | uuid FK | |
| vendedor_id | uuid FK | login del empleado |
| turno | enum | manana \| tarde |
| fecha | timestamptz | |
| subtotal / recargo / total | numeric | recargo según medio de pago |
| medio_pago | enum | efectivo \| debito \| credito \| transferencia \| billetera_virtual |
| referencia_cupon | text? | nº de cupón del POSnet (registro manual) |
| comprobante_tipo | enum? | A \| B \| C \| interno (si ARCA activo) |
| estado | enum | confirmada \| anulada |
| offline_id | uuid | idempotencia para sync offline |

### `venta_items`
| Campo | Tipo | Notas |
|---|---|---|
| venta_id | uuid FK | |
| pieza_id | uuid FK | |
| precio_venta_momento | numeric | precio al vender (auditoría) |
| precio_compra_momento | numeric | costo al vender (para balance) |
| descuento | numeric? | si entró en oferta |

La fase 3 agrega, sin duplicar el stock, `cajas`, `sesiones_caja`,
`movimientos_caja`, `venta_pagos`, `contadores_venta` y `auditoria`.
`ventas` suma el descuento general, la sesión de caja, el pago combinado y
quién autorizó el descuento. `venta_pagos` es el detalle de cada medio: en
efectivo guarda lo recibido y el vuelto, y solo el importe neto entra en el
efectivo esperado. `users.puede_descontar` autoriza descuentos a un empleado.
El catálogo público no tiene una tabla de stock propia. Desde la migración
0013, un cierre con diferencia exige una observación y deja el resultado
equilibrada, faltante o sobrante.

### `devoluciones`
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| venta_id / pieza_id | uuid FK | |
| motivo | enum | defecto \| cambio \| error_carga \| otro |
| reingresa_a_stock | bool | |
| usuario_id / fecha | | auditoría |

La migración 0018 no reemplaza la venta. Agrega
`operaciones_devolucion`, `reintegros_devolucion` y `fotos_devolucion`.
Cada renglón de `venta_items` guarda `condicion_comercial` y
`cambio_voluntario`. Una unidad aceptada solo puede devolverse una vez
en la misma venta. El crédito usa el importe histórico, con el descuento
general repartido. `sesiones_caja.motivo_apertura` registra una apertura
hecha para devolver efectivo. La migración 0019 bloquea la confirmación
antes de reutilizar una clave. Las migraciones 0020 y 0021 separan el
crédito del canje del descuento comercial, guardan el valor reconocido de
cada unidad y el reintegro pendiente y realizado, y deshabilitan la
limpieza de pruebas sobre el laboratorio. Las migraciones 0022 y 0023
reconstruyen operaciones anteriores solo cuando la evidencia alcanza,
serializan los reintegros de una misma operación y desempatan los
centavos por el identificador del medio. El detalle está en
`DEVOLUCIONES.md`.

La reconstrucción histórica solo actualiza una operación cuando la
evidencia cierra. Si no cierra, queda en `devoluciones_revision`. Un
neto legado en cero puede coincidir con reintegros en cero aunque se
haya perdido el crédito; ese caso hay que conciliarlo antes de
producción. El laboratorio del propietario no tenía devoluciones al
aplicar `0022` y `0023`.

---

## Operación y analítica

### `cierres_turno` (snapshots inmutables)
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| tenant_id, fecha, turno | | |
| snapshot | json | totales, ventas del turno, por vendedor, por medio de pago |
| cerrado_por | uuid FK | |

### `medio_pago_config` — recargos por medio de pago (detalle de `tenant_config`).

### `alertas`
| Campo | Tipo | Notas |
|---|---|---|
| id | uuid PK | |
| tipo | enum | stock_lento \| sugerencia_semanal \| sugerencia_estacional \| fiscal |
| payload | json | piezas/fechas sugeridas |
| estado | enum | pendiente \| vista \| descartada |

### Fiscalidad (Fase 7)
- `iva_compras`, `iva_ventas` (o derivados de `ventas`/`compras` con IVA discriminado)
- `comprobantes` (Fase 8): tipo A/B/C, CAE, punto de venta, numeración oficial
- `impuestos_config`: IIBB %, municipal, períodos

---

## Notas de implementación

1. **RLS multi-tenant:** toda consulta filtrada por `tenant_id` del token del usuario.
2. **Sync offline:** cola local (IndexedDB en PWA) con `offline_id` idempotente;
   conflictos resueltos por "última escritura gana" + auditoría, salvo stock
   (transaccional: una pieza solo puede venderse una vez, constraint en DB).
3. **Precio de venta** = `precio_compra × (1 + coef/100)`, donde `coef` = particular
   si `llave_activa`, si no el global (o de categoría). Siempre visible como
   recargo y margen.
4. **Matching visual:** al tomar la foto se calcula hash + embedding; se comparan
   contra `piezas` del mismo tenant; umbral alto → match directo; medio → top-3
   para confirmación humana; bajo → alta de pieza nueva.

## Ampliación de inventario (Fase 2)

`piezas` sigue siendo una unidad física con código propio desde 1000. El modelo
comercial y la variante se agregan encima, sin fusionar prendas ya cargadas.

- `modelos`: nombre, categoría, marca, descripción e identidad estable. La
  vidriera reutiliza `estado_publicacion`, `oculto`, `destacado` y
  `reposicion_prevista`. `orden_vidriera` define el orden de presentación.
  El catálogo público exige `estado_publicacion = 'listo'` y `oculto` falso.
  Un ingreso nuevo queda en borrador hasta que el dueño lo publica.
- `vidrieras`: una fila por comercio, con activación, nombre comercial, slug
  público, descripción, contacto, WhatsApp, `whatsapp_pais`, horarios y las
  opciones de precio, cantidad, falta de stock y `ocultar_sin_foto`. El país
  es un código ISO de dos letras o queda vacío. La migración `0017` no
  reescribe los números ya guardados. La visita anónima no lee esta tabla.
  Si `ocultar_sin_foto` está activo, el catálogo omite los modelos que no
  tienen fotografía.
- `plantillas_etiqueta`: plantillas troqueladas del comercio, con
  orientación, medidas, márgenes, separaciones, filas y columnas. La
  migración es `0015_plantillas_etiqueta`.
- La publicación explícita desde el ingreso usa
  `preparar_vidriera_del_ingreso`, de la migración `0016`. Autoriza solo
  la fotografía de esa carga.
- `variantes`: talle y color de un modelo. Una reposición del mismo talle y color
  no crea otro modelo.
- `fotografias`: rutas privadas del bucket `prendas`, separadas por tienda.
  Hay una imagen de ficha y una miniatura. El bucket sigue privado. La vidriera
  entrega una foto solo si la función pública autoriza esa ruta.
- `movimientos_stock`: ingreso y ajuste, con motivo. El estado no se cambia por
  fuera de ese registro, salvo la venta y la devolución que ya existían.
- `ingresos`: clave de idempotencia para que un reintento no duplique unidades.

El punto de integración del motor visual es `app/lib/inventario/motor.ts`.
Mientras `motorVisual` sea null, el comerciante elige el modelo a mano.
`lib/vision.ts` no se modifica desde esta etapa.
