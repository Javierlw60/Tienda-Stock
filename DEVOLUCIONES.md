# Devoluciones y reingreso

Fase 4 de `PLAN.md`. Implementada el 29/12/2026 en
`trabajo/04-devoluciones-reingreso`, a partir de `ccd569e`.
No es una fase nueva y no reemplaza Reportes.

## Qué hace

El comerciante busca una venta por número, fecha o código de prenda, o
escanea el código individual. El escaneo abre la venta y selecciona la
unidad. No confirma la devolución.

En la venta se eligen las unidades exactas. Cada una conserva su código,
su identidad y su fotografía. No se crea una pieza nueva.

La operación puede ser una devolución o un cambio. El cambio es una sola
operación para quien atiende: la venta original queda intacta y se vincula
la entrega de la prenda nueva. Si el valor es igual, no hay movimiento de
dinero. Si hay diferencia, se registra solo lo cobrado o lo reintegrado.

## Reglas comerciales

- El crédito de cada unidad es el importe histórico cobrado, después del
  descuento particular y de la parte proporcional del descuento general.
  El último renglón recibe el resto del redondeo.
- No se reintegra más de lo cobrado en esa venta.
- Una unidad no se devuelve dos veces en la misma venta. Si vuelve a
  venderse, puede devolverse en la venta nueva.
- Una unidad que no pertenece a la venta se rechaza.
- La condición comercial queda guardada en el renglón: normal, promoción,
  oferta por antigüedad o liquidación. También queda si admitía cambio
  voluntario. La liquidación no rechaza sola un reclamo.
- El reclamo no aceptado se registra con fundamento. No cambia stock ni caja.
- El reintegro sugerido reparte el importe entre los medios de la venta
  original. El dueño puede cambiar esa distribución con un motivo. El
  empleado no.
- Efectivo entregado ahora sale de la caja abierta. Si queda pendiente, no
  hay egreso hasta que se marca realizado.
- Tarjeta, transferencia y billetera quedan pendientes. No hay reintegro
  bancario externo.
- Una caja cerrada no se reabre ni se modifica. Si hace falta efectivo, se
  abre una sesión nueva, incluso el mismo día, con el efectivo realmente
  disponible y el motivo de la apertura.
- El comprobante es interno y no fiscal. Queda preparado el vínculo para
  una factura o nota de crédito futura, sin ARCA.

## Datos

Migración `0018_devoluciones.sql`:

- `venta_items.condicion_comercial` y `venta_items.cambio_voluntario`
- `operaciones_devolucion`, `reintegros_devolucion`, `fotos_devolucion`
- ampliación de `devoluciones`
- `sesiones_caja.motivo_apertura`
- funciones de búsqueda, confirmación, historial y reintegro

Migración `0019_devoluciones_cierre.sql`:

- la confirmación bloquea la venta y la clave antes de decidir si ya existía
- el laboratorio puede retirar solo piezas cuyo nombre empieza por
  `Prueba devolución`

Las escrituras directas de devoluciones quedan revocadas. La confirmación
es una función del servidor, con el comercio de la sesión.

## Pruebas del 29/12/2026

`npx tsc --noEmit` terminó sin errores.

`npx playwright test tests/devoluciones.spec.ts` pasó 5 pruebas. Usan
Tienda Beta y piezas `Prueba devolución`. Al terminar quedaron 7 ventas,
67 piezas, 29 fotografías y las dos cajas. La sesión abierta de Tienda
Alfa, con efectivo inicial 10000, no se tocó.

Cubierto: devolución total y parcial, reingreso, merma, doble devolución,
misma clave, dos claves a la vez, varias unidades, descuento general,
pago combinado, precio histórico distinto del actual, cambio con
diferencia, aislamiento de Tienda Alfa, empleado sin cambio de
distribución, empleado que sí puede devolver, reventa y nueva devolución,
y la pantalla en 1280, 412×915 y 915×412. Escanear seleccionó la unidad
y no confirmó.

## Correcciones de la auditoría

Migraciones `0020` y `0021`.

- El canje no usa `ventas.descuento` para el crédito. Guarda valor
  devuelto, crédito reconocido, crédito aplicado, valor nuevo, cobrado,
  reintegro pendiente y reintegro realizado.
- La prenda entregada conserva su valor reconocido. Un canje posterior o
  una devolución usan ese valor, no el efectivo cobrado en la última
  entrega.
- Un reintegro pendiente sigue en su operación. Otro canje no lo borra ni
  lo duplica.
- La base reconstruye el reparto. El indicador `sugerido` del cliente no
  autoriza una excepción. Solo el dueño puede apartarse, con motivo y
  auditoría.
- El reparto usa centavos y mayores restos, en la pantalla y en PostgreSQL.
- Un reclamo rechazado deja `reingresa_a_stock` en falso. No mueve stock,
  caja ni la venta.
- `retirar_prueba_devolucion` ya no puede ejecutarse. Las pruebas escriben
  solo en la base `tienda_devoluciones_prueba`, que se borra al terminar.
- Un cambio exige caja abierta, igual que una venta nueva. El cambio de
  igual valor no suma ingresos. Una sesión cerrada no se modifica.

Las pruebas se ejecutan con `node scripts/laboratorio/probar-devoluciones.mjs`.

## Cierre técnico

Migraciones `0022` y `0023`. No se reescribieron las migraciones ya
aplicadas.

El laboratorio del propietario se leyó antes de reconstruir: 0
`operaciones_devolucion`, 0 `devoluciones` y 0 `reintegros_devolucion`.
La migración no inventó operaciones. En una instalación con datos
anteriores a `0020`, reconstruye el crédito, el cobrado, el pendiente y
el realizado solo cuando las unidades, la venta vinculada y los
reintegros coinciden. Si falta un importe o las cifras no cierran, deja
la operación en `devoluciones_revision` y no la actualiza sola. No
duplica reintegros ni movimientos de caja. También corrige el valor
reconocido de la prenda entregada en un canje histórico, que `0020`
había podido tratar como descuento comercial.

`marcar_reintegro_realizado` bloquea primero la operación, después el
reintegro y, si hay efectivo, la caja abierta. Dos reintegros distintos
de la misma operación se confirman uno después del otro. Cada uno queda
realizado una sola vez. Los acumulados salen de los registros
individuales.

El desempate de centavos usa el identificador del medio, en este orden:
`billetera_virtual`, `credito`, `debito`, `efectivo`, `transferencia`.
La pantalla y PostgreSQL agrupan por medio y usan centavos enteros. El
orden de la interfaz o de la reconstrucción histórica no cambia el
resultado.

## Distribución de dos medios

Cuando el dueño activa «Cambiar la distribución sugerida» y hay dos
medios, el formulario muestra un deslizador. El primer medio queda a la
izquierda y el segundo a la derecha, cada uno con su importe. El extremo
izquierdo deja todo en el primer medio y el derecho todo en el segundo.
Los importes se calculan en centavos y siempre suman el reintegro. Se
pueden escribir a mano y quedan sincronizados con el deslizador. Hay
accesos a los extremos y un botón para restablecer la distribución
sugerida. Con un solo medio no hay deslizador. Con tres o más se edita
cada importe. Mover el control no confirma la operación. El motivo de
la excepción sigue siendo obligatorio si la distribución cambia. El
efectivo a entregar ahora se distingue del reintegro ya realizado.

## Ajustes finales de interfaz

Si cambian las unidades, el canje, la decisión o el importe a
reintegrar, el formulario vuelve a la distribución sugerida, apaga la
excepción anterior y pide de nuevo el fundamento si el dueño personaliza
el reparto nuevo. Mover el deslizador o escribir un importe no
restablece esa edición. Un aviso breve indica que se actualizó el
importe. Si el reintegro pasa a cero, se ocultan los controles y se
limpian los valores del formulario.

En pesos argentinos el deslizador avanza de a $100. El intervalo queda
en `intervalo-deslizador.ts` para una moneda futura del comercio. No se
toma del país del WhatsApp y todavía no hay pantalla de configuración.
Si uno de los medios es efectivo, ese importe queda en múltiplos de
$100 y el otro recibe el complemento exacto. Los extremos siguen siendo
exactos aunque el total no sea múltiplo de $100. Un total menor a $100
se reparte de a un centavo. La edición manual conserva los centavos.
Los cálculos internos siguen en centavos enteros. No se redondea el
importe adeudado ni se modifican importes históricos ni la lógica de
PostgreSQL.

La presentación usa formato argentino. Si no hay centavos, no se
muestran decimales. Los campos editables conservan la precisión.

Las comprobaciones de interfaz de estos ajustes están en
`scripts/laboratorio/probar-reparto-ui.mjs`.

## Decisiones comerciales del 29/12/2026

El propietario adoptó estas cuatro reglas:

1. El motivo Cambio es un canje en la misma operación: se devuelve una
   prenda, se entrega otra y se cobra o se reintegra solo la diferencia.
2. Si la venta tuvo descuento general, cada unidad reintegra su parte
   proporcional del total cobrado. El último renglón recibe el resto.
   También queda guardada la condición comercial de esa venta.
3. El reintegro sugerido sigue la proporción de los medios cobrados. El
   dueño puede cambiar esa distribución con un fundamento. El empleado no.
4. Si la caja de la venta original ya está cerrada, el efectivo sale de
   la sesión abierta. El cierre anterior no se modifica. Si no hay sesión
   abierta, se abre una nueva el mismo día, con el efectivo realmente
   disponible y el motivo de la apertura.

La venta original se conserva. El crédito de un cambio sucesivo usa el
valor reconocido de la prenda entregada. Los reintegros pendientes y los
realizados quedan separados. Los reclamos aceptados y los rechazados
quedan en el historial. Un rechazo no mueve stock ni caja.

## Revisión física del propietario

En el Samsung S26 Ultra el propietario confirmó el deslizador, los
incrementos de $100, la edición manual de un importe y la actualización
automática del otro medio.

Queda pendiente, para la próxima jornada, una mejora menor de
sensibilidad táctil. Hoy no se modifica. Esa mejora no debe alterar
intervalos, cálculos, precisión ni reglas comerciales.

Esta revisión no cubre todavía la devolución, el reingreso, la merma, el
canje, la caja ni el historial con operaciones confirmadas.

## Limitación de reconstrucción histórica

Las migraciones `0022` y `0023` reconstruyen un canje anterior solo
cuando las unidades, la venta vinculada y los reintegros coinciden. Si
falta un importe o las cifras no cierran, la operación queda en
`devoluciones_revision`.

Codex señaló un caso que esa detección puede no ver: un neto legado en
cero puede coincidir con reintegros en cero aunque se haya perdido el
crédito. Antes de producción hay que conciliar las cadenas históricas
con el valor reconocido de cada prenda. El laboratorio del propietario
no tenía devoluciones al aplicar esas migraciones.

## Pruebas físicas pendientes del 30/12/2026

Estas pruebas no se ejecutan el 29/12/2026. Primero se reanuda el
laboratorio. El ajuste menor del deslizador puede hacerse antes, sin
cambiar las reglas comerciales.

No usar las ventas 000001 a 000007 ni las piezas ya existentes para
confirmar operaciones. Esas filas se conservan.

Preparar datos nuevos e identificables, con el prefijo
`Prueba física 30/12` en el nombre de cada prenda:

- prendas de igual valor, de mayor valor y de menor valor
- una venta con un solo medio y otra con medios combinados
- fotografías de prueba, separadas de las 29 fotografías actuales

Anotar, antes y después, stock, historial, caja y movimientos. Cada
prueba confirma una sola operación y deja el comprobante.

Orden:

1. Devolución total y reingreso de la misma unidad.
2. Devolución parcial.
3. Devolución por merma.
4. Cambio por una prenda de igual valor.
5. Cambio por una prenda de mayor valor.
6. Cambio por una prenda de menor valor.
7. Cambio sucesivo sobre la prenda recibida.
8. Reintegro con medios combinados, incluido el deslizador.
9. Cierre de caja y apertura excepcional el mismo día, con motivo.
10. Lectura final de stock, historial y movimientos económicos.

Al terminar, las ventas, piezas y fotografías previas tienen que seguir
iguales, salvo las filas nuevas de `Prueba física 30/12`.

## Qué ya está aprobado y qué no

Pruebas automatizadas aprobadas el 29/12/2026:

- `npx tsc --noEmit`
- `node scripts/laboratorio/probar-devoluciones.mjs`, en
  `tienda_devoluciones_prueba`
- `node --experimental-strip-types scripts/laboratorio/probar-reparto-ui.mjs`
- revisión de interfaz en escritorio y celular, sin confirmar operaciones

Revisión visual del propietario: el deslizador en el Samsung S26 Ultra,
con la observación de sensibilidad táctil.

Pruebas físicas pendientes: las diez del apartado anterior.

## Pendiente

- Sensibilidad táctil del deslizador, en la próxima jornada.
- Pruebas físicas de devolución, canje, caja e historial.
- Configuración de política por comercio.
- Promociones y rotación completas. Esta fase solo guarda la condición
  de la venta.
- Reportes diarios que consoliden varias sesiones de caja.
- Factura y nota de crédito.
- Reintegros externos con el proveedor de pago.
- Conciliación histórica de canjes antes de producción.
