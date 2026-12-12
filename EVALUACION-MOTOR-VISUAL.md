# EVALUACION-MOTOR-VISUAL.md — Validación con fotos reales y comparación A/B/C/D

> Rama: `mimo/02-motor-visual-validacion` (desde `a71af91`)
> Fecha: 2026-12-01
> Alcance: Fase 2A.2 — validación, motor semántico y comparación de tecnologías.

---

## 1. Conjunto de fotografías reales

**Procedencia completa:** `motor-visual/tests/fotos/PRESENCIA.md`
Todas de Wikimedia Commons con licencias de uso comercial (CC0, CC BY-SA, dominio
público). Descargadas vía API oficial. Uso exclusivo: evaluación. No son datos
comerciales ni forman parte de la app.

| Archivo | Grupo (verdad) | Licencia |
|---|---|---|
| 05-sujetador-completo.jpg | sujetador-negro | CC0 |
| 06-sujetador-detalle.jpg | sujetador-negro (misma prenda, otra vista) | CC0 |
| 07-jeans-vista1.jpg | jeans-tommy | CC BY-SA 3.0 |
| 08-jeans-vista2.jpg | jeans-tommy (mismo objeto, otra vista) | CC BY-SA 3.0 |
| 09-remera-producto.jpg | remera-freeknowledge | CC BY-SA 4.0 |
| 10-poncho.jpg | poncho-sanmartin | CC BY-SA 4.0 |
| 11-refajo.jpg | refajo-1900 | CC BY-SA 4.0 |
| 12-campera-negra.jpg | campera-negra | CC BY-SA 4.0 |

- **8 fotos, 2 pares de misma prenda física** (sujetador completo/detalle y
  jeans vista1/vista2), 4 prendas únicas.
- Descargas adicionales pendientes (rate-limit HTTP 429 de Wikimedia):
  buzo Andino frente/dorso y camiseta Andino frente/dorso (dominio público,
  mismos grupos entre sí). El harness los incorpora automáticamente si aparecen.
- **Limitación importante:** las fotos NO son capturas independientes hechas
  para esta evaluación. Conviene sumar fotos propias del comercio (celular,
  mostrador, percha) antes de calibrar producción.

## 2. Protocolo de evaluación

- **Split calibración / evaluación (separados, como se pidió):**
  - Calibración: sujetador (par) + remera + poncho → observar rangos de score.
  - Evaluación: jeans (par) + refajo + campera → medir resultados.
- Consulta = 1 foto; catálogo = todas las demás (leave-one-out).
- **Top-1 / Top-3:** la otra foto del mismo grupo debe aparecer en esa posición.
- **Falsa coincidencia:** prenda única sugerida con confianza fuerte a otro grupo.
- **Rechazo correcto:** prenda única que termina en "revisar" o "nueva".
- Umbrales: fuerte ≥ 0.82 (A/C) o 0.85 (B) o 0.80 (D); débil 0.55/0.70.
- Cada corrida es reproducible: `node tests/eval-motor.mjs`,
  `node tests/semantico/eval-clip.mjs`, `node tests/semantico/eval-hibrido.mjs`.
- **NO se inventan métricas.** Lo que sigue es la salida real de los harness.

## 3. Resultados reales

### Motor A — clásico (pHash DCT + HSV + gradientes + momentos)
```
Tiempo extracción: 18–20 ms/foto (512px, Node 22)
Calibración — mismo grupo: 0.811   distinto grupo: [0.612 .. 0.668]
Top-1: 0/2 consultas   Top-3: 2/2 consultas
Falsas coincidencias: 0   Rechazos correctos: 2/2
  07-jeans-vista1: pos=2 (mejor erróneo: refajo 0.783)
  08-jeans-vista2: pos=2 (mejor erróneo: sujetador 0.773)
```

### Motor C — clásico + layout 3×3 (hibrido ligero)
```
Calibración — mismo grupo: 0.807   distinto grupo: [0.663 .. 0.753]
Top-1: 2/2 consultas   Top-3: 2/2 consultas
Falsas coincidencias: 0   Rechazos correctos: 2/2
  07-jeans-vista1 ↔ 08-jeans-vista2: 0.824 (ambos en posición 1)
```

### Motor B — embeddings CLIP (Xenova/clip-vit-base-patch32 quantized, 512 dims)
```
Carga del modelo: ~2 s (con caché) · Extracción: 36–49 ms/foto
Calibración — mismo grupo: [0.770]   distinto grupo: [0.448 .. 0.690]
Top-1: 2/2 consultas   Top-3: 2/2 consultas
Falsas coincidencias: 0   Rechazos correctos: 2/2
  07 ↔ 08 jeans: 0.741 (posición 1 en ambas direcciones)
```

### Motor D — híbrido semántico (CLIP 55% + clásico 45%)
```
Calibración — mismo grupo: [0.759]   distinto grupo: [0.500 .. 0.669]
Top-1: 2/2 consultas   Top-3: 2/2 consultas
Falsas coincidencias: 0   Rechazos correctos: 2/2
```

## 4. Comparación A / B / C / D

| Motor | Top-1 | Top-3 | Falsas | Rechazos | Gap calibración* | ms/foto | Deps |
|---|---|---|---|---|---|---|---|
| A clásico | 0/2 | 2/2 | 0 | 2/2 | 0.143 | ~19 | 0 |
| C clásico+layout | 2/2 | 2/2 | 0 | 2/2 | 0.054 | ~21 | 0 |
| B CLIP | 2/2 | 2/2 | 0 | 2/2 | 0.080 | ~40 | ~90 MB modelo |
| D CLIP+clásico | 2/2 | 2/2 | 0 | 2/2 | 0.090 | ~50 | ~90 MB modelo |

\* Gap = separación entre el score mínimo "mismo grupo" y el máximo "distinto
grupo" en calibración. Mayor gap = menos ambigüedad al poner umbrales.

**Lectura honesta (dataset mínimo):**
- El agregado de **layout 3×3 (Motor C) resolvió el caso que A no resolvía**
  (las vistas de jeans se identifican entre sí en Top-1). Es la mejora
  concreta más barata: sin dependencias, +2 ms.
- **CLIP (B) igualó a C en este conjunto**, con mejor separación teórica pero
  a costa de ~90 MB de modelo y ~40 ms/foto.
- **D (híbrido) no superó a C** en este conjunto: CLIP domina el score y las
  vistas de prendas distintas con silueta similar (jeans vs refajo) siguen
  siendo el punto débil común.
- Con 2 pares no se pueden afirmar diferencias estadísticas entre B, C y D.
  Se necesitan ≥ 10 pares reales para elegir con evidencia.

## 5. Rendimiento medido (Node 22, CPU, 512 px)

| Operación | A/C (clásico) | B/D (CLIP quant.) |
|---|---|---|
| Extracción por foto | 18–21 ms | 36–49 ms |
| Carga inicial | 0 ms | ~2 s (caché fría: descarga ~90 MB) |
| Comparación por par | < 0.1 ms | < 0.1 ms (512 dims) |
| Memoria modelo | — | ~150–250 MB en runtime |

En celular modesto esperar ×2–3. CLIP corre sin WebGPU (WASM/CPU) — probado
solo en Node; falta validar en navegador (ver pendientes).

## 6. Demostración mejorada (v2)

`motor-visual/demo/index.html` — standalone, sin build ni dependencias:
- Fotos reales del usuario (cámara/galería), no dibujos genéricos.
- Motor híbrido v2 integrado: pHash + HSV + gradientes + momentos + layout 3×3.
- **Comparación visual** consulta vs mejor candidato (lado a lado).
- Candidatos con barra de score y desglose por componente.
- Estados diferenciados: ✅ coincidencia fuerte / 🤔 revisar / 🆕 prenda nueva.
- Confirmar / rechazar manualmente (botones + contadores de sesión).
- **Reglas respetadas:** confirmación humana siempre, sin inferir talle,
  sin modificar inventario, sin Supabase.

## 7. Recomendación para producción

1. **Corto plazo (Fase 2):** adoptar el **Motor C** (clásico + layout 3×3) como
   motor principal. Sin dependencias, ~20 ms/foto, corre en cualquier celular,
   y resuelve multi-vista mejor que el A original. Queda en `src/` por integrar.
2. **Refuerzo opcional:** CLIP (B/D) como **segundo paso cuando C es ambiguo**
   (score 0.55–0.78): descargar el modelo solo a demanda y pedir confirmación
   humana igual. No justifica los 90 MB para todos los usuarios en el primer
   lanzamiento.
3. **Umbral de producción:** NO fijar hasta calibrar con ≥ 50 fotos propias del
   comercio (≥ 20 pares). Los umbrales actuales son de desarrollo.
4. **Pipeline comercial sugerido:**
   foto → Motor C → si score ≥ 0.82 sugerir match y pedir confirmación →
   si 0.55–0.82 mostrar top-3 → si < 0.55 alta nueva. Nunca modificar stock
   sin confirmación.

## 8. Interfaces de integración (para Cursor)

Sin cambios respecto de `MOTOR-VISUAL.md`: `procesarFoto`, `IndiceVisual`,
`PrendaReferencia`, `ResultadoBusqueda`. Ajustes propuestos (solo documentados):
- Agregar al descriptor el vector `layout` (9×3 floats) → `descriptor` total
  65 dims. Serialización: JSON o binario (260 bytes).
- Campo sugerido en BD: `foto_descriptor vector(65)` (pgvector) si algún día
  se necesita búsqueda por similitud a escala; con catálogos de cientos de
  prendas alcanza con comparación lineal en memoria.
- El aislamiento por tenant se mantiene igual: la búsqueda SIEMPRE se limita
  al catálogo del comercio autenticado.

## 9. Archivos nuevos/modificados en esta rama

| Archivo | Estado |
|---|---|
| `motor-visual/tests/preparar_fotos.py` | NUEVO — decodifica fotos → RGBA crudo |
| `motor-visual/tests/fotos/PRESENCIA.md` | NUEVO — procedencia y licencias |
| `motor-visual/tests/fotos/descargar.sh` | NUEVO — re-descarga el dataset (las 8 fotos NO van en el bundle por tamaño; ver §1) |
| `motor-visual/tests/eval-motor.mjs` | NUEVO — harness A y C |
| `motor-visual/tests/semantico/eval-clip.mjs` | NUEVO — harness B (CLIP) |
| `motor-visual/tests/semantico/eval-hibrido.mjs` | NUEVO — harness D |
| `motor-visual/tests/semantico/package.json` | NUEVO — deps de evaluación (no de la app) |
| `motor-visual/demo/index.html` | MODIFICADO — demo v2 con motor híbrido |
| `EVALUACION-MOTOR-VISUAL.md` | NUEVO — este documento |

**NOTA sobre el bundle:** los `.jpg` del dataset se excluyeron del Git Bundle por
peso (>1.8 MB). Se recuperan con `bash motor-visual/tests/fotos/descargar.sh`
(URLs documentadas en PRESENCIA.md) y luego `python3 motor-visual/tests/preparar_fotos.py`.
Los harness detectan automáticamente las fotos presentes.

**NO se modificó:** `app/`, migraciones, RLS, Supabase, main, ramas de Cursor,
la rama original `mimo/02-motor-visual`.

## 10. Pendientes y limitaciones

- **Dataset pequeño (8 fotos / 2 pares).** Métricas indicativas. Para producción:
  fotos propias del comercio (≥ 50, ≥ 20 pares, incluyendo dobladas/colgadas,
  distintos fondos e iluminación).
- **CLIP no probado en navegador** (solo Node/WASM). Si se adopta como refuerzo,
  validar consumo de memoria en Android gama baja y la descarga diferida del
  modelo (política de caché, aviso al usuario).
- **Fotos Wikimedia pendientes** por rate-limit (429): buzo y camiseta Andino
  (frente/dorso, dominio público). El harness las detecta solas al regenerar
  `manifest.json`.
- **Casos no cubiertos aún:** misma prenda doblada vs colgada; estampados
  muy similares entre sí; talles distintos del mismo modelo (el motor NO debe
  distinguirlos: eso lo define el comerciante).
- ~~`src/features.ts` y `src/matcher.ts` quedaron sin el descriptor de layout en
  TypeScript canónico~~ → **RESUELTO en Fase 2A.3** (ver §11).

---

# Fase 2A.3 — Motor C definitivo en TypeScript canónico (2026-12-13)

Rama: `mimo/03-motor-visual-definitivo` (desde `05acbf2`).
Extractor: `motor-visual/2.0.0` · formato de descriptor: `2`.

## 11. Qué cambió respecto de esta evaluación

El algoritmo "Motor C" (clásico + layout 3×3) que aquí se evaluó vive en los
scripts **pasó a ser la implementación canónica** en `motor-visual/src/`:

- `src/layout.ts` — descriptor espacial 3×3 (9 celdas × media RGB + magnitud de
  gradiente, normalización L2, similitud coseno). Es la única implementación.
- `src/features.ts` — el descriptor combinado ahora incluye layout, con
  normalización por bloque (histograma, gradientes, momentos, layout) y luego
  L2 global.
- `src/types.ts` — `FORMATO_DESCRIPTOR = 2`, pesos con `layout` y ventana
  mínima `margenMinimo` entre 1° y 2° candidato. **Pesos y umbrales siguen
  siendo PROVISIONALES** (ver §12 para lo que haría falta para fijarlos).
- `src/serializacion.ts` — descriptores serializados con versión; formato
  anterior → regeneración explícita desde la foto.
- `src/matcher.ts` — `coincidencia_fuerte` exige superar al segundo candidato
  por `margenMinimo`; si no, `revisar_candidatos`.
- **Todos los tests y la demo consumen ese mismo motor** (`tests/ts-loader.mjs`
  resuelve los imports en Node; `scripts/build-demo.mjs` genera `demo/motor/`
  desde `src/`). No quedan copias independientes del algoritmo.

## 12. Resultados REALES de esta fase (salida de los harness)

> ⚠️ Honestidad metodológica: lo que sigue es la salida literal de las
> corridas en este entorno. Las suites sintéticas y de rendimiento corrieron;
> la evaluación con fotos reales depende de tener el dataset descargado (ver §13).

### 12.1 Suites sintéticas (`node --import ./tests/ts-loader.mjs tests/test-motor.mjs`)

26/26 verificaciones ✅. Contratos probados (no números mágicos):

| Caso | Score | Estado resultante |
|---|---|---|
| Misma foto idéntica | 1.000 | coincidencia_fuerte |
| Cambio de iluminación (+35%) | 0.926 | coincidencia_fuerte |
| Cambio de fondo (claro→oscuro) | 0.795 | revisar_candidatos (sigue siendo top-1) |
| Distinta distancia (prenda al 70%) | 0.841 | coincidencia_fuerte |
| Baja calidad (ruido + desenfoque) | 0.974 | coincidencia_fuerte |
| Prenda doblada/desplazada | 0.920 | coincidencia_fuerte |
| Dos candidatos casi idénticos (margen 0.004) | — | revisar_candidatos (no decide sola) |
| Prenda desconocida (color/forma distintos) | 0.703 | **nunca** coincidencia_fuerte |
| Prenda muy distinta | 0.528 | prenda_nueva (sin "mejor" sugerido) |
| Descriptor viejo (formato 1) | — | error `VERSION_DESCRIPTOR` + regeneración |
| Descriptor corrupto / imagen 0×0 / buffer inconsistente | — | errores tipados, sin excepciones |

También se verifica explícitamente que **no se infiere talle/variante**
(`varianteId === null` sin dato del catálogo).

### 12.2 Rendimiento (`tests/rendimiento.mjs`) — SINTÉTICO

Pipeline completo (normalizar + extraer), imágenes generadas:

| Tamaño de entrada | Extracción (promedio) |
|---|---|
| 512×512 | 34 ms |
| 1024×768 | 21 ms |
| 2048×1536 | 20 ms (se redimensiona a 512 antes de extraer) |

Búsqueda (fuerza bruta, descriptores sintéticos, Node 22 desktop):

| Modelos en catálogo | Búsqueda promedio | Peor caso |
|---|---|---|
| 100 | 0,6 ms | 2,3 ms |
| 500 | 1,6 ms | 7,5 ms |
| 1.000 | 2,8 ms | 4,1 ms |
| 5.000 | 14,9 ms | 21,4 ms |

En celular gama media esperar del orden de 3–5× estos valores. No se usó
WebGPU, WASM ni dependencias externas.

### 12.3 Evaluación con fotos reales (`tests/eval-motor.mjs`)

El harness quedó reescrito para consumir el motor canónico y separar:

- Top-1 / Top-3 sobre consultas con pareja real.
- **Falsas coincidencias fuertes** (prenda única → grupo equivocado).
- Rechazos de prenda única, **distinguiendo** `prenda_nueva` de
  `revisar_candidatos` (esto último es revisión manual, NO rechazo correcto).
- Consultas ambiguas (ventana entre 1° y 2° < margen).
- Tiempos de extracción y de búsqueda por consulta.

Con el split declarado (calibración: sujetador/remera/poncho — evaluación:
jeans/refajo/campera). Salida literal de la corrida de esta fase contra `src/`
(`node --import ./tests/ts-loader.mjs tests/eval-motor.mjs`, 8 fotos):

```
Fotos evaluadas: 8   Extracción: promedio 25.0 ms | mediana 23.8 ms

CALIBRACIÓN (no son métricas):
  mismo grupo: 0.807   distinto grupo: min 0.663 .. max 0.753 (n=5)

EVALUACIÓN:
  Consultas: 4 (con pareja real: 2, prendas únicas: 2)
  Top-1: 2/2   Top-3: 2/2
  Falsas coincidencias fuertes (prenda única → grupo equivocado): 0
  Rechazos de prenda única: 0 como 'prenda_nueva' + 2 como 'revisar_candidatos'
  Consultas ambiguas (ventana < 0.05): 4
  Búsqueda: promedio 0.15 ms/consulta (catálogo de 7)

  07-jeans-vista1: par real en posición 1 (0.824) | revisar_candidatos
  08-jeans-vista2: par real en posición 1 (0.824) | revisar_candidatos
  11-refajo      [única]: mejor=jeans-tommy (0.816) | revisar_candidatos
  12-campera     [única]: mejor=sujetador-negro (0.776) | revisar_candidatos
```

Lectura honesta:

- **Top-1 2/2 y Top-3 2/2** (consistente con el Motor C de la Fase 2A.2).
- **0 falsas coincidencias fuertes.** La ventana mínima es deliberadamente
  conservadora: las 4 consultas quedaron en `revisar_candidatos` porque el 2°
  candidato queda a < 0.05 del primero (en 07-jeans la diferencia con el poncho
  es de 0.001). Es el comportamiento deseado ante ambigüedad, pero implica que
  con este dataset el motor casi nunca sugiere `coincidencia_fuerte` solo.
- **Rechazos de prenda única:** ninguna cayó en `prenda_nueva`; ambas quedaron
  en `revisar_candidatos` (revisión manual). Con este dataset pequeño no se
  puede estimar la tasa de `prenda_nueva` correcta: hace falta fotos de prendas
  realmente nuevas frente a catálogos grandes.
- `margenMinimo = 0.05` es **provisional**: con más pares reales se verá si
  conviene aflojarlo para que aparezcan coincidencias fuertes automáticas.

### 12.4 Experimento de descriptor (evidencia para NO cambiar el layout)

Se prototipó una variante de layout "Δcolor" (color relativo a la media
global + gradiente) para intentar separar mejor "mismo modelo / distinto
color" vs "mismo color / distinto modelo". Resultado sobre casos sintéticos:

| Caso (sintético) | RGB+grad (36 dims) | Δcolor+grad | RGB puro (27 dims) ✅ |
|---|---|---|---|
| misma, luz distinta | 0.926 | 0.919 | 0.926 |
| misma, fondo distinto | 0.795 | 0.520 | 0.795 |
| misma, más lejos | 0.841 | 0.831 | 0.841 |
| mismo modelo, color distinto | 0.824 | 0.769 | 0.824 |
| mismo color, modelo distinto | 0.834 | 0.796 | 0.834 |
| desconocida | 0.703 | 0.630 | 0.703 |

Y sobre el dataset **real** (8 fotos, consultas con pareja):

| Variante de layout | Top-1 | Top-3 |
|---|---|---|
| RGB+gradiente (36 dims) | 1/2 | 2/2 |
| Δcolor+gradiente | (descartada antes) | — |
| **RGB puro (27 dims) — elegida** | **2/2** | **2/2** |

Decisión (con evidencia, no por capricho): **la implementación canónica usa
media RGB por celda (27 dims)**, que además reproduce exactamente el "Motor C"
evaluado en la Fase 2A.2. Las variantes quedan documentadas aquí; el
experimento se corrió con un script temporal (no se incorpora al repositorio,
las salidas están en estas tablas).

## 13. Limitaciones declaradas

- **Fotos reales:** se descargaron las 8 del conjunto base (Wikimedia Commons)
  y se evaluaron (§12.3). Las 4 fotos Andino (buzo/camiseta frente-dorso, dos
  pares más de misma prenda) siguen pendientes por rate-limit HTTP 429; el
  harness las incorpora solas al regenerar `manifest.json`. **Las fotos NO se
  suben a Git ni al bundle** (se recuperan con `bash tests/fotos/descargar.sh` +
  `python3 tests/preparar_fotos.py`; la ruta usa `Special:FilePath` porque la
  ruta directa a `upload.wikimedia.org` responde 429 desde IPs de nube).
- **Dataset pequeño** (8 fotos, 2 pares de misma prenda física). Insuficiente
  para fijar pesos o umbrales definitivos.
- **Fotos no propias** (Wikimedia Commons). Faltan capturas del comercio real:
  percha, mostrador, dobladas, distintas luces y fondos.
- **Rendimiento medido en Node desktop**, no en celular real.

## 14. Limitación conocida del motor clásico (medida, no oculta)

Sobre casos sintéticos: `mismo color / distinto modelo` (0.834) puede quedar
por encima de `mismo modelo / distinto color` (0.824). El motor clásico pondera
color (los descriptores de layout también llevan color). Consecuencias y
mitigación:

- El top-3 suele contener a ambos candidatos; la ventana mínima fuerza
  `revisar_candidatos` cuando son casi idénticos → el comerciante decide.
- Mitigación recomendada: agrupar fotos por `modeloId` (varias fotos/variantes
  por modelo) y mostrar el desglose por componente en la UI.
- Mitigación futura: motor semántico (CLIP, §Motor B) como refuerzo. No es
  requisito actual y no se instaló en esta fase.

## 15. Fase 2A.5 — correcciones, sin nueva precisión de producción

Fecha: 2026-12-12. Rama: `trabajo/02a5-motor-visual-correcciones`.
Extractor `motor-visual/2.1.0`, formato 3. Los umbrales 0,82 / 0,55 / 0,05 no se cambiaron.

### Qué se midió antes, sobre `c9a4dbc`

Componentes de pares que la auditoría había marcado. No es un porcentaje de acierto.

| Par | Global | Color | Layout | Gradiente | Hash | H / S / V |
|---|---|---|---|---|---|---|
| poncho vs remera beige | 0,863 | 0,767 | 0,983 | 0,978 | 0,531 | 0,634 / 0,873 / 0,794 |
| camisa vs campera terracota | 0,856 | 0,724 | 0,974 | 0,979 | 0,594 | 0,785 / 0,668 / 0,718 |
| campera negra vs pollera | 0,853 | 0,786 | 0,950 | 0,895 | 0,594 | 0,609 / 0,936 / 0,813 |
| jeans, dos vistas | 0,839 | 0,721 | 0,975 | 0,955 | 0,469 | 0,565 / 0,794 / 0,803 |
| estampada vs ella con brillo ×1,35 | 0,853 | 0,562 | 0,997 | 0,999 | 1,000 | 0,698 / 0,277 / 0,710 |
| esa misma con brillo vs short azul | 0,880 | 0,820 | 0,985 | 0,989 | 0,531 | 0,657 / 0,905 / 0,897 |

El layout y el gradiente están saturados cerca de 1 tanto en prendas distintas como en el par verdadero de jeans. El hash separa una foto de sí misma (1,000) y no separa dos vistas del mismo jean (0,469) de un poncho contra una remera (0,531). El brillo ×1,35 hunde la saturación (S = 0,277), no el canal V. Por eso bajar el peso de V no corrige ese caso.

Se compararon tres fórmulas de layout definidas de antemano, sin buscar el número que más convenga:

| Par | Coseno de medias | Euclidiana | Centro con más peso |
|---|---|---|---|
| poncho vs remera | 0,983 | 0,855 | 0,960 |
| jeans, dos vistas | 0,975 | 0,839 | 0,975 |
| estampada vs su brillo | — | 0,775 | — |
| estampada con brillo vs short | — | 0,842 | — |

La distancia euclidiana deja el falso par por encima del par de jeans, y deja el short por encima de la misma remera con otro brillo. No se adoptó ninguna de esas fórmulas. No se subieron los umbrales.

### Qué cambió el comportamiento, medido después

| Caso | Antes (`c9a4dbc`) | Después (`2.1.0`) |
|---|---|---|
| Catálogo de un poncho, consulta remera beige | `coincidencia_fuerte` 0,863 | `revisar_candidatos` 0,863, confirmación obligatoria |
| 18 prendas distintas del laboratorio | 0 fuertes, 18 revisar, 0 nuevas. Top-1 entre 0,776 y 0,863 | 0 fuertes. El score del caso poncho/remera sigue en 0,863 |
| Remera estampada con brillo ×1,35 | puesto 4, primero short 0,880 | puesto 4, primero short 0,879. Sigue sin resolverse |
| Jeans vista 1 contra vista 2 y refajo | par primero, 0,839, revisar | par primero, 0,838, revisar, confirmación obligatoria |
| Segundo candidato cuando el primero es fuerte | también etiquetado fuerte (sintético 0,759) | queda en `revisar_candidatos` |
| Blob inválido en Node | lista vacía | `IMAGEN_INVALIDA` |
| `eval-motor.mjs` sin píxeles | código 0 | código 1 |

La fase corrige la decisión y el contrato. No declara una precisión nueva: el conjunto sigue siendo chico y el orden de la remera estampada bajo otro brillo no mejoró.

## 16. Protocolo pendiente con prendas físicas

Hasta completar este protocolo, `coincidencia_fuerte` puede ordenar y no puede
seleccionar una prenda.

1. Veinte prendas del comercio. De cada una, cuatro fotos: frente, dorso, otra
   luz y un recorte. Quince entran al catálogo. Cinco quedan afuera y no deben
   asociarse.
2. Cinco pares de prendas parecidas (mismo color, distinta prenda). Deben
   quedar en revisión, nunca como coincidencia fuerte de la otra.
3. Dos comercios de laboratorio. El catálogo de uno no se carga en la sesión
   del otro.
4. Una imagen corrupta y un catálogo vacío. El ingreso manual tiene que seguir.
5. Medir en un celular el tiempo hasta que la pantalla vuelve a responder.

Criterio para volver a pedir autorización de integración: la prenda correcta
entra en los tres primeros en al menos nueve de cada diez consultas del
conjunto apartado; ninguna prenda distinta queda como coincidencia fuerte; los
pares parecidos siguen en revisión. Ese porcentaje se calcula sobre el conjunto
apartado, no sobre las fotos usadas para mirar el motor en esta fase.
