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
- `src/features.ts` y `src/matcher.ts` quedaron sin el descriptor de layout en
  TypeScript canónico; el algoritmo está probado en los harness y la demo v2.
  Integración pendiente: agregar `layout()` a `features.ts` y actualizar pesos.
