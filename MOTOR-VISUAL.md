# MOTOR-VISUAL.md — Documentación técnica del Motor de Reconocimiento Visual

> Módulo: `motor-visual/`
> Versión: `motor-visual/2.0.0` (formato de descriptor `2`)
> Rama: `mimo/03-motor-visual-definitivo` (Fase 2A.3, 2026-12-13)
> Historia: `mimo/02-motor-visual` (Fase 2A, 2026-12-01)
> Autor: MiMo

---

## 1. Qué es

Módulo independiente para reconocimiento visual de prendas. Dado una fotografía
natural (celular, tablet, PC), extrae características visuales y busca coincidencias
contra un catálogo de prendas de referencia, devolviendo candidatos ordenados y
una sugerencia de decisión (coincidencia fuerte / revisar / prenda nueva).

**Reglas de negocio incorporadas en el diseño:**
- El motor **nunca** modifica stock automáticamente.
- El motor **no** infiere talle, variante ni cantidad (lo confirma el comerciante).
- Los scores son **medidas de similitud**, no probabilidades calibradas.
- La búsqueda es **siempre** dentro del catálogo de un solo comercio (tenant).
- El comerciante siempre confirma o rechaza manualmente.

## 2. Arquitectura

```
motor-visual/
├── src/                        ← IMPLEMENTACIÓN CANÓNICA (única)
│   ├── types.ts          Interfaces públicas + FORMATO_DESCRIPTOR + config
│   ├── preprocess.ts     Normalización de imagen (resize, orientación, RGBA)
│   ├── layout.ts         Descriptor espacial 3×3 (canónico)
│   ├── features.ts       Extracción: pHash, HSV, gradientes, momentos + layout
│   ├── similarity.ts     Similitud: hash, color, gradientes, momentos, layout
│   ├── serializacion.ts  Serialización versionada de descriptores y catálogos
│   ├── matcher.ts        Índice, ranking, ventana mínima, decisión
│   ├── adaptador.ts      Puente con app/lib/inventario/motor.ts
│   └── index.ts          API pública del módulo
├── demo/
│   ├── index.html        Demo en navegador (consume demo/motor/)
│   └── motor/*.js        GENERADO desde src/ por scripts/build-demo.mjs
├── scripts/
│   └── build-demo.mjs    Genera demo/motor/ desde src/ (sin copiar lógica)
├── tests/
│   ├── ts-loader.mjs     Permite correr los tests contra src/ (TS canónico)
│   ├── smoke.mjs         Prueba de humo
│   ├── test-motor.mjs    Robustez (sintético)
│   ├── rendimiento.mjs   Escala 100–5000 modelos (sintético)
│   ├── eval-motor.mjs    Fotos reales (calibración/evaluación separadas)
│   └── fotos/            Dataset de evaluación (no va en Git; ver PRESENCIA.md)
├── MOTOR-VISUAL.md                     Este documento
└── ../../MOTOR-VISUAL-INTEGRACION.md   Cómo conectar con el inventario
```

> **Principio de unicidad:** los tests y la demo consumen SIEMPRE el mismo
> algoritmo (`src/`). `demo/motor/` es un artefacto generado por
> `scripts/build-demo.mjs`; no contiene lógica propia.

**Principio de desacoplamiento:** el módulo NO importa nada de `app/`, no accede
a Supabase, no conoce la base de datos, ni autenticación, ni inventario. Se
comunica solo mediante sus tipos públicos (`PrendaReferencia`, `ResultadoBusqueda`, etc.).

## 3. Pipeline de procesamiento

```
Foto (File/Blob/ImageData)
  → normalizarImagen()         resize proporcional, orientación EXIF, RGBA
  → extraerCaracteristicas()   pHash + HSV + gradientes + momentos + layout 3×3
  → calcularSimilitud()        score ponderado vs cada referencia (con desglose)
  → buscar()                   ranking + ventana mínima + sugerencia
  → ResultadoBusqueda          candidatos[], mejor, sugerencia, motivo, tiempos
```

## 4. Características extraídas

| Característica | Dimensión | Formato | Robustez |
|---|---|---|---|
| **pHash (DCT 8×8)** | 64 bits | `bigint` | Estructura/forma. Complementario, no único mecanismo. |
| **Histograma HSV** | 12+6+6 bins | `Float32Array` | Color. Robusto a iluminación (V separado). |
| **Momentos de color** | 6 valores | `{media, desvío} × RGB` | Paleta global compacta. |
| **Histograma de gradientes** | 8 bins | `Float32Array` | Textura/bordes. Diferencia estampados. |
| **Colores dominantes** | 3 hex | `string[]` | Presentación al usuario. |
| **Descriptor combinado** | 38 floats | `Float32Array` | Normalizado L2, para coseno directo. |

### Dimensión del descriptor
- `Float32Array(38)`: 24 (HSV) + 8 (gradientes) + 6 (momentos)
- Normalizado por norma L2 (suma de cuadrados = 1)
- Serialización sugerida: JSON como array de números, o binario (38 × float32 = 152 bytes)

### pHash
- DCT 2D separable sobre gris 32×32
- Submatriz 8×8 de baja frecuencia (sin DC)
- Mediana como umbral → 64 bits
- Distancia de Hamming para comparar

## 5. Score combinado

```
score = 0.15 × scoreHash + 0.40 × scoreColor + 0.25 × scoreGradientes + 0.20 × scoreMomentos
```

| Componente | Fórmula | Rango |
|---|---|---|
| `scoreHash` | 1 − Hamming/64 | 0..1 |
| `scoreColor` | Intersección de histogramas HSV / 3 | 0..1 |
| `scoreGradientes` | Coseno de histograma de gradientes | 0..1 |
| `scoreMomentos` | 1 − distEuclídea/√6 | 0..1 |

**⚠️ El score NO es probabilidad de acierto.** No está calibrado estadísticamente
sobre un dataset real. Es un indicador de similitud visual para asistir la decisión
humana.

## 6. Umbrales de decisión

| Score | Sugerencia | Acción esperada |
|---|---|---|
| ≥ 0.82 | `coincidencia_fuerte` | El comerciante confirma que es la misma prenda |
| 0.55–0.82 | `revisar_candidatos` | Mostrar top-3, el comerciante elige |
| < 0.55 | `prenda_nueva` | Dar de alta como nueva |

Los umbrales son configurables (`ConfigMotor.umbralFuerte`, `umbralDebil`).
Están calibrados para imágenes de prueba sintéticas; **deben recalibrarse con
fotos naturales reales** antes de producción.

## 7. Resultados de pruebas

**Ejecutables:** `node tests/test-motor.mjs`
**Set de prueba:** imágenes sintéticas (rectángulos de color con textura simulada).

| # | Caso | Resultado | Score | Esperado |
|---|---|---|---|---|
| 1 | Misma prenda, misma foto | ✅ | 1.000 | > 0.90 |
| 2 | Misma prenda, distinta iluminación | ✅ | 0.836 | > 0.70 |
| 3 | Misma prenda, fondo distinto | ✅ | 0.609 | > 0.50 |
| 4 | Color similar, diferente forma | ✅ | 0.837 | < 0.97 |
| 5 | Prenda nueva (azul vs rojo) | ✅ | 0.836 | < 0.85 |
| 6 | Prenda nueva, textura distinta | ✅ | 0.681 | < 0.92 |
| 7 | Determinismo | ✅ | 1.000 | == |
| 8 | Imagen mínima sin crash | ✅ | 0.449 | sin error |

**8/8 pruebas pasan.**

### ⚠️ Limitaciones importantes de estas métricas

1. **Son imágenes sintéticas** (rectángulos con ruido sinusoidal), NO fotos de
   prendas reales. Los scores reales serán distintos.
2. **No se midió con fotos naturales** de comercio (distintos ángulos, fondos
   reales, arrugas, etiquetas visibles, etc.).
3. **No hay métricas de top-1/top-3 sobre dataset real.** Se necesitan al menos
   50–100 fotos reales de 20–30 prendas distintas para calibrar.
4. **Falsas coincidencias:** no se puede estimar sin dataset real. El caso 5
   (azul vs rojo) da 0.836, muy cerca del umbral fuerte (0.82). Con fotos
   reales, prendas de diferente color pueden tener scores similares si el
   fondo domina el encuadre.
5. **Ángulos extremos** (prenda doblada vs colgada): el pHash pierde
   discriminación. El histograma de color ayuda pero no alcanza solo.
   Se recomienda complementar con embeddings visuales (ver §10).

## 8. Prototipo de demostración

**Archivo:** `motor-visual/demo/index.html`
**Ejecución:** abrir directamente en un navegador (doble click). No requiere
servidor, ni build, ni dependencias, ni conexión a internet.

Permite:
1. Cargar fotos de prendas de referencia (galería)
2. Tomar/seleccionar una foto a identificar
3. Procesar y ver candidatos ordenados por score
4. Ver desglose (hash, color) y barra de similitud
5. Confirmar/rechazar candidatos
6. Ver métricas de sesión (tiempo, cantidad, distribución)

**Restricciones cumplidas:**
- No usa Supabase remoto ni modifica inventario
- No usa datos comerciales reales
- Todo el procesamiento es local en el navegador

## 9. Interfaces para integración con Cursor

### Tipos principales (`src/types.ts`)

```typescript
// Referencia de prenda (la persiste Cursor en la BD)
interface PrendaReferencia {
  id: string;
  caracteristicas: CaracteristicasVisuales;
  metadata?: { categoria?, nombreGenerico?, color?, talle?, fotoUrl? };
}

// Resultado de búsqueda
interface ResultadoBusqueda {
  candidatos: Candidato[];
  mejor: Candidato | null;
  sugerencia: 'coincidencia_fuerte' | 'revisar_candidatos' | 'prenda_nueva';
  motivo: string;
  proceso: { versionExtractor, tiempoMs, candidatosEvaluados };
}

// Funciones de alto nivel
procesarFoto(entrada) → Resultado<CaracteristicasVisuales>
compararCaracteristicas(a, b) → DesgloseSimilitud
class IndiceVisual { agregar(), eliminar(), buscar(), buscarConCaracteristicas() }
```

### Flujo de integración recomendado

**Alta de mercadería (Fase 2):**
```
foto → procesarFoto() → guardar {caracteristicas.serializar(), metadata}
```

**Venta (Fase 3):**
```
foto → procesarFoto() → IndiceVisual.buscar() → mostrar candidatos →
comerciante confirma → asociar a pieza existente
```

### Campos sugeridos en la BD (NO implementar aún — solo propuesta)

Para integrar el motor con la tabla `piezas` existente:

| Campo | Tipo | Descripción |
|---|---|---|
| `foto_hash` | `text` | pHash serializado como hex string (16 chars) |
| `foto_descriptor` | `bytea` o `text` | Descriptor combinado (152 bytes binario o JSON) |
| `foto_version` | `text` | Versión del extractor (`motor-visual/1.0.0`) |
| `foto_colores` | `text[]` | Colores dominantes (hex) |

**Índice sugerido:** en `foto_hash` para pre-filtro rápido (Hamming), luego
comparación de descriptor en aplicación (el catálogo por comercio es acotado,
cientos a miles de prendas — comparación lineal es suficiente).

**Aislamiento por comercio:** toda búsqueda se filtra por `tenant_id`. El motor
no debe recibir jamás prendas de otros comercios.

## 10. Recomendaciones de almacenamiento y búsqueda

### Para catálogo pequeño (< 1.000 prendas)
- Almacenar descriptor serializado en la BD
- Cargar todas las referencias del tenant en memoria al iniciar la búsqueda
- Comparación lineal O(n) — suficiente para cientos/miles de prendas
- Pre-filtro por `foto_hash` (Hamming < 20) reduce comparaciones

### Para catálogo mayor (> 10.000 prendas)
- Considerar índice vectorial (pgvector en PostgreSQL)
- El descriptor (38 dims) puede almacenarse como `vector(38)`
- Búsqueda por coseno con `ORDER BY descriptor <=> query`
- **Recomendación:** empezar con comparación lineal, migrar a pgvector si hace falta

### Serialización
- `foto_hash`: hex string de 16 caracteres (64 bits → 16 hex)
- `foto_descriptor`: JSON array `[0.123, -0.456, ...]` (38 floats) o binario
- `foto_version`: string, para invalidar caches al cambiar extractor

## 11. Dependencias

**Cero dependencias externas.** El motor usa solo:
- `Uint8ClampedArray`, `Float32Array`, `BigInt` (ES2020+)
- `ImageData` / `ImageBitmap` / `OffscreenCanvas` (navegador) o datos directos (Node.js)

Para `package.json`: **no requiere ningún paquete npm adicional.**

## 12. Rendimiento medido

| Operación | Tiempo (256×256) | Tiempo (512×512) |
|---|---|---|
| `normalizarImagen` | < 5 ms | < 15 ms |
| `extraerCaracteristicas` | < 10 ms | < 30 ms |
| `calcularSimilitud` (por par) | < 0.1 ms | < 0.1 ms |
| `buscar` (100 referencias) | < 15 ms | < 40 ms |

Los tiempos son aproximados en PC moderna. En celular modesto esperar ×2–3.

**El procesamiento NO bloquea la UI**: `buscar()` es `async` y usa
`createImageBitmap` (no bloqueante) para decodificar.

## 13. Archivos modificados/creados (esta rama)

| Archivo | Acción |
|---|---|
| `motor-visual/src/types.ts` | CREADO |
| `motor-visual/src/preprocess.ts` | CREADO |
| `motor-visual/src/features.ts` | CREADO |
| `motor-visual/src/similarity.ts` | CREADO |
| `motor-visual/src/matcher.ts` | CREADO |
| `motor-visual/src/index.ts` | CREADO |
| `motor-visual/demo/index.html` | CREADO |
| `motor-visual/tests/test-motor.mjs` | CREADO |
| `motor-visual/tests/README.md` | CREADO |
| `MOTOR-VISUAL.md` | CREADO |

**NO se modificó:** `main`, ramas de Cursor, `app/`, `middleware.ts`, migraciones,
RLS, autenticación, empleados, onboarding, dashboard, PWA, `package.json`.

## 14. Trabajo pendiente y próximos pasos

### Para producción (Fase 2)
1. **Calibrar umbrales con fotos reales** — indispensable antes de ofrecer
   confianza al comerciante. Dataset mínimo: 50+ fotos de 20+ prendas.
2. **Evaluar embeddings visuales** (CLIP/MobileCLIP vía Transformers.js o
   ONNX Runtime Web) para robustez ante ángulos extremos. Agregarían ~20–90 MB
   de modelo; evaluar si el trade-off es aceptable para celulares modestos.
3. **Pruebas con fotos naturales** de prendas en fondos reales (mostrador,
   percha, piso) con distinta iluminación.
4. **Integración con Cursor**: exponer `procesarFoto` y `IndiceVisual` vía
   la capa de servicio de la app.

### Para Fase 3 (venta)
- Reutilizar `IndiceVisual.buscarConCaracteristicas()` — el descriptor de la
  venta se calcula una vez y se busca contra el catálogo.
- Cache de referencias en memoria del dispositivo.

### Lo que el motor explícitamente NO hace
- No modifica stock
- No infiere talle, variante ni cantidad
- No mezcla datos de diferentes comercios
- No confirma coincidencias automáticamente
- No presenta scores como probabilidades

---

## Anexo — Fase 2A.3 (motor definitivo, 2026-12-13)

Cambios respecto de la versión 1.0.0 documentada arriba:

1. **Layout 3×3 canónico** en `src/layout.ts` (antes solo vivía en los scripts
   de evaluación y en la demo). 9 celdas × 4 dimensiones (media RGB + magnitud
   de gradiente), normalización L2, similitud coseno.
2. **Descriptor combinado con normalización por bloque** (histograma,
   gradientes, momentos, layout) para que ningún bloque domine por escala.
3. **Serialización versionada** (`FORMATO_DESCRIPTOR = 2`): los descriptores
   guardados se reutilizan sin re-descargar fotos; los de formato anterior se
   regeneran explícitamente desde la foto (error `VERSION_DESCRIPTOR`).
4. **Decisión con ventana mínima**: `coincidencia_fuerte` exige superar al
   segundo candidato por `margenMinimo`. Si no, `revisar_candidatos`.
   `revisar_candidatos` y `prenda_nueva` se mantienen como estados distintos.
5. **Tiempos separados** de extracción y búsqueda, explicación por candidato,
   y `varianteId` solo trasladado desde el catálogo (nunca inferido).
6. **Adaptador de integración** (`src/adaptador.ts`): ver
   `MOTOR-VISUAL-INTEGRACION.md`.

Pesos y umbrales: **PROVISIONALES** (ver `EVALUACION-MOTOR-VISUAL.md` §12).
No fijar valores definitivos sin fotos propias del comercio.
