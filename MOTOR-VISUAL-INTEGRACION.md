# MOTOR-VISUAL-INTEGRACION.md — Cómo conectar el motor con el inventario

> Rama: `mimo/03-motor-visual-definitivo`
> Motor: `motor-visual/` (extractor `motor-visual/2.1.0`, formato de descriptor `3`)
> Fecha: 2026-12-13
> Alcance: Fase 2A.3 — motor definitivo + preparación de integración.
> **Este documento NO modifica `app/`.** Describe cómo hacerlo cuando Cursor lo decida.

---

## 1. Qué hay hoy

| Pieza | Estado | Dónde |
|---|---|---|
| Motor canónico (layout 3×3 + clásico) | ✅ implementado y probado | `motor-visual/src/` |
| Serialización versionada de descriptores | ✅ implementada | `motor-visual/src/serializacion.ts` |
| Adaptador para el inventario | ✅ implementado | `motor-visual/src/adaptador.ts` |
| Punto de integración reservado | 🔌 intacto, sin tocar | `app/lib/inventario/motor.ts` (rama `trabajo/02-inventario`) |
| Persistencia en Supabase | ❌ fuera de alcance de esta fase | — |
| Vidriera digital | ❌ fuera de alcance | — |

## 2. Flujo comercial soportado

```
1. El comerciante fotografía una prenda          (cámara o galería)
2. El motor analiza la fotografía                (extracción local, sin nube)
3. Busca SOLO dentro del catálogo de SU comercio (aislamiento por tenant)
4. Devuelve hasta 3 candidatos relevantes        (score + explicación)
5. El comerciante confirma un modelo existente   (o decide crear uno nuevo)
   └── el motor NO decide: sugiere. La confirmación es SIEMPRE humana.
6. El comerciante elige talle, color y cantidad  (el motor NUNCA infiere talles)
7. El inventario registra unidades y códigos     (lo hace app/, no el motor)
```

## 3. Contrato de datos que devuelve el motor

`SugerenciaModelo` (ver `motor-visual/src/adaptador.ts`):

| Campo | Tipo | Significado |
|---|---|---|
| `modeloId` | `string` | Identificador del modelo candidato (lo provee el catálogo). |
| `varianteId` | `string \| null` | Variante **solo si el catálogo la tiene cargada**. `null` si no. El motor no infiere talle/color. |
| `score` | `number` | Similitud visual 0..1. **NO es probabilidad de acierto.** |
| `estado` | `'coincidencia_fuerte' \| 'revisar_candidatos' \| 'prenda_nueva'` | Estado de coincidencia. |
| `explicacion` | `string` | Texto legible ("color 92%, estructura 81%, …") para mostrar al comerciante. |
| `tiempoMs` | `number` | Tiempo de procesamiento de la consulta. |
| `versionDescriptor` | `string` | Versión del descriptor usado (para depurar mezclas de versiones). |
| `desglose` | `object` | Score por componente (hash, color, gradientes, momentos, layout). |

`ResultadoSugerencia` agrega `tiempoExtraccionMs`, `tiempoBusquedaMs`,
`tiempoTotalMs` y `candidatosEvaluados` (útil para métricas de la app).

### Estados: qué significa cada uno

- `coincidencia_fuerte` — el mejor candidato supera el umbral **y** supera al
  segundo por una ventana mínima. Aun así, el comerciante confirma.
- `revisar_candidatos` — hay parecidos, pero no hay forma automática de decidir
  (score intermedio **o** candidatos casi idénticos entre sí). **No es un
  rechazo**: es "mirá y elegí".
- `prenda_nueva` — no hay nada suficientemente parecido en el catálogo.

> ⚠️ Diferencia que la UI debe respetar: `revisar_candidatos` ≠ `prenda_nueva`.
> Contar "rechazos correctos" mezclando ambas sería mentir con la métrica.

## 4. Contrato de integración

Esta fase no modifica `app/`. El punto reservado en
`app/lib/inventario/motor.ts` (`motorVisual = null`, `sugerir(Blob)` →
`{ modeloId, confianza }[]`) no alcanza: pierde el estado, no carga catálogo y
el formulario no llama al motor.

Cuando se autorice la integración, el servidor arma el catálogo de **un solo
comercio** y llama a `MotorInventario`. El navegador no envía el JSON del
descriptor.

```ts
const motor = crearMotorVisualParaInventario();
motor.sincronizar(itemsDeEstaTienda); // o motor.cargarCatalogo(jsonDelServidor)
const resultado = await motor.sugerirDetallado(imageData);
```

| Situación | Cómo se distingue | Qué hace el ingreso |
|---|---|---|
| Foto ilegible | `ok: false`, `IMAGEN_INVALIDA` o `PROCESAMIENTO_FALLIDO` | Sigue a mano. No muestra candidatos. |
| Catálogo sin modelos | `sugerencia: 'catalogo_vacio'` | Sigue a mano. No es una prenda nueva. |
| Nada parecido | `sugerencia: 'prenda_nueva'`, `sugerencias: []` | Alta de modelo nuevo. No preselecciona. |
| Hay parecidos | `revisar_candidatos` o `coincidencia_fuerte` | Muestra hasta 3 **modelos**. La persona confirma. |

Reglas del contrato:

1. El catálogo sale de la tienda de la sesión. El motor no filtra tenants: si le pasan mezclas, las compara.
2. Los descriptores se calculan en el servidor, desde la miniatura ya validada por `optimizarFoto`, y se guardan con `tenant_id`, formato y extractor. Hace falta una migración nueva. `0001_init.sql` no se toca.
3. El ranking es de modelos. Varias fotos del mismo `modeloId` ocupan un puesto.
4. `requiereConfirmacion` es siempre `true`. `coincidencia_fuerte` destaca; no vincula.
5. Si el motor falla, el formulario de ingreso queda como está hoy.
6. En el navegador, `createImageBitmap` pide `resizeWidth` para no decodificar la foto de la cámara a tamaño completo. La extracción que sigue es síncrona: la aplicación no debe correrla en medio de un gesto largo sin ceder el hilo. En el servidor se entra por `ImageData`, porque Node no tiene `createImageBitmap`.
7. `confianza` del tipo viejo no se usa como probabilidad. El campo vigente es `score`, con `estado` y `motivo`.
8. `varianteId` solo se copia si todas las fotos de ese modelo declaran la misma. El motor no infiere talle.
9. `app/lib/vision.ts` no se conecta junto con este módulo.

### Cómo traer el código del motor a la app

`motor-visual/` no tiene dependencias externas y sus imports internos son
relativos sin extensión (compatibles con el bundler de Next):

1. Copiar `motor-visual/src/` a `app/lib/motor-visual/` (o publicarlo como
   workspace package si preferís no duplicar).
2. No hace falta transpilar nada: es TypeScript estándar, sin `enum`, sin
   decorators, sin dependencias de Node.
3. Corre en navegador (usa `createImageBitmap` / `OffscreenCanvas` cuando
   existen) y en Node (para tests y jobs).

## 5. Descriptores precalculados: no bajar todas las fotos

Regla de oro: **una búsqueda NO debe descargar ni procesar todas las fotos del
inventario**. El motor compara descriptores (≈ 1 KB por foto) ya calculados.

### Cuándo se calculan

- **Alta de foto** (ficha/mini ya subidas a Supabase Storage): calcular el
  descriptor de la imagen reducida (la `mini` alcanza) con
  `precalcularDescriptor(imagen)` → `serializarCaracteristicas(car)` y guardarlo.
- **Búsqueda**: cargar solo la lista de descriptores del tenant y llamar
  `motor.sincronizar(items)` o `motor.cargarCatalogo(json)`.

### Dónde guardarlos (sugerencia, no implementada)

- Columna `descriptor_visual jsonb` en `fotografias`, o tabla
  `descriptores_visuales (tenant_id, foto_id, formato, descriptor jsonb)`.
- **Siempre con `tenant_id`**: el aislamiento por comercio lo garantiza la
  consulta, el motor solo compara contra lo que le cargan.
- Índice recomendado: `(tenant_id, formato)`.

### Formato y regeneración

`DescriptorSerializado` lleva `formato: 2` + `extractor`. Si mañana cambia el
algoritmo, sube `FORMATO_DESCRIPTOR` en `motor-visual/src/types.ts` y:

```ts
import { requiereRegeneracion, deserializarCaracteristicas } from '.../serializacion';

if (requiereRegeneracion(fila.descriptor_json)) {
  // regenerar desde la foto original (NUNCA se "adivina" lo que falta)
  const car = await precalcularDescriptor(blobDeLaFoto);
}
```

Deserializar un formato anterior devuelve error explícito `VERSION_DESCRIPTOR`
con instrucción de regeneración. Es un mecanismo controlado, no una
compatibilidad silenciosa: los descriptores 1.x no tienen layout y no se puede
reconstruir sin la imagen.

## 6. Compatibilidad con celulares (prioridad: ejecución local)

- **Sin APIs pagas y sin nube**: todo el procesamiento es JS/TS puro en el
  dispositivo. Sin WebGPU, sin WASM, sin modelos pesados, sin CLIP.
- **Imágenes grandes**: `normalizarImagen()` reduce a 512 px antes de extraer
  (medido: 2048×1536 → extracción ≈ 20 ms en Node desktop; en celular gama
  media esperar del orden de 3–5× más).
- **Memoria**: el pipeline usa buffers temporales que el GC libera al terminar
  (`createImageBitmap` se cierra explícitamente; no se retienen píxeles, solo
  el descriptor). No cachear `ImageData` de muchas fotos a la vez: cachear
  descriptores.
- **Archivos inválidos / errores**: el motor responde con errores tipados
  (`IMAGEN_INVALIDA`, `DIMENSION_INVALIDA`, `PROCESAMIENTO_FALLIDO`, …) en vez
  de lanzar excepciones. La app muestra el error y deja continuar a mano.
- **Continuación manual**: `sugerir()` devuelve `[]` ante cualquier fallo; el
  ingreso manual de modelo/talle/color/cantidad nunca depende del motor.
- **Sin CLIP en esta fase**: queda reservado como mejora futura (ver
  `EVALUACION-MOTOR-VISUAL.md` para la comparación A/B/C/D).

## 7. Reglas de negocio que el motor ya respeta (y la app debe respetar)

1. **Nunca inferir talles.** El motor no emite talle, color ni cantidad. El
   `varianteId` que devuelve es un id que el catálogo ya tenía cargado.
2. **Nunca registrar mercadería ni modificar stock sin confirmación humana.**
   El motor no escribe en ninguna parte.
3. **No confundir similitud visual con probabilidad estadística.** El score es
   una medida de parecido 0..1; no está calibrado como probabilidad de acierto.
   En la UI decir "parecido al 87%", no "87% de probabilidad de que sea la misma".
4. **Aislamiento por comercio**: la búsqueda es siempre contra el catálogo del
   tenant. La app arma el catálogo; el motor no conoce la base de datos.

## 8. Rendimiento esperado (medido, ver `tests/rendimiento.mjs`)

| Escenario | Tiempo (Node desktop, CPU) |
|---|---|
| Extracción (foto 512 px) | ≈ 30 ms |
| Extracción (foto grande, tras redimensionar) | ≈ 20 ms |
| Búsqueda en catálogo de 100 modelos | ≈ 0,6 ms |
| Búsqueda en catálogo de 1.000 modelos | ≈ 2,8 ms |
| Búsqueda en catálogo de 5.000 modelos | ≈ 15 ms |

Búsqueda por fuerza bruta sobre descriptores en memoria: suficiente para
catálogos de comercio reales. Si algún día hay decenas de miles de modelos, se
puede agregar un índice aproximado sin tocar el algoritmo de descriptores.

## 9. Pruebas

```bash
cd motor-visual
node --import ./tests/ts-loader.mjs tests/smoke.mjs        # humo
node --import ./tests/ts-loader.mjs tests/test-motor.mjs    # sintéticas (robustez)
node --import ./tests/ts-loader.mjs tests/rendimiento.mjs  # escala 100–5000
node --import ./tests/ts-loader.mjs tests/eval-motor.mjs    # fotos reales
```

Todas las suites ejecutan **el mismo TypeScript canónico** de `src/`
(`tests/ts-loader.mjs` solo resuelve los imports sin extensión). No hay copias
independientes de la lógica de reconocimiento.

Para las fotos reales: `bash tests/fotos/descargar.sh` y
`python3 tests/preparar_fotos.py` (procedencia y licencias en
`tests/fotos/PRESENCIA.md`).

## 10. Lo que queda pendiente (declarado, no oculto)

- Persistencia de descriptores en Supabase y migración correspondiente
  (fuera de alcance de esta fase, sin migraciones ni toques a producción).
- Calibración de pesos/umbrales con fotos propias del comercio: los valores
  actuales son **provisionales**. Hacen falta más pares de misma prenda real
  (celular, percha, mostrador) antes de fijarlos.
- Integración efectiva en `app/` (decisión de Cursor; esta fase no la ejecuta).
- CLIP / motor semántico: posible mejora futura, no requisito actual.
- Orden de candidatos cuando hay variantes de color del mismo modelo: el motor
  clásico pondera color y puede ubicar un mismo modelo en distinto color por
  debajo de otro modelo del mismo color (limitación medida y documentada en
  `EVALUACION-MOTOR-VISUAL.md`). Mitigación recomendada: agrupar variantes bajo
  `modeloId` y mostrar el top-3 para que el comerciante decida.
