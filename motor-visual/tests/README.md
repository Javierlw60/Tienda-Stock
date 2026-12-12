# Tests del Motor Visual

Todas las suites ejecutan **el código TypeScript canónico** de `src/`
(`tests/ts-loader.mjs` resuelve los imports sin extensión para Node 22+).
No hay copias independientes de la lógica de reconocimiento.

```bash
cd motor-visual

# humo: el motor carga y calcula
node --import ./tests/ts-loader.mjs tests/smoke.mjs

# robustez con imágenes sintéticas (iluminación, fondo, distancia, calidad,
# ambiguos, desconocidas, serialización, errores)
node --import ./tests/ts-loader.mjs tests/test-motor.mjs

# rendimiento: extracción + búsqueda con catálogos de 100 a 5.000 modelos
node --import ./tests/ts-loader.mjs tests/rendimiento.mjs

# evaluación con fotos REALES. Si faltan, el proceso termina con error.
node --import ./tests/ts-loader.mjs tests/eval-motor.mjs

# regresión de los defectos de la auditoría 2A.4 (imágenes sintéticas)
node --import ./tests/ts-loader.mjs tests/regresion-auditoria.mjs

# regresión con fotos ya existentes. Sin FOTOS_LAB, FOTOS_WIKI y
# SHARP_PACKAGE, termina con error. No instala dependencias.
node --import ./tests/ts-loader.mjs tests/regresion-fotos.mjs
```

## Fotos reales

Las fotos NO se guardan en Git. Para regenerar el dataset de evaluación
(Wikimedia Commons, licencias en `tests/fotos/PRESENCIA.md`):

```bash
cd tests/fotos
bash descargar.sh        # o bash reintentar.sh si hay rate-limit (HTTP 429)
cd ..
python3 preparar_fotos.py   # requiere Pillow; genera fotos/raw/*.raw
```

`eval-motor.mjs` termina con código 1 si faltan las fotos. No informa éxito
en ese caso.

## Qué es sintético y qué no

| Suite | Imágenes | Sirve para |
|---|---|---|
| `test-motor.mjs` | sintéticas (generadas) | contratos de comportamiento y robustez |
| `rendimiento.mjs` | sintéticas + descriptores aleatorios | tiempos de extracción y escala |
| `eval-motor.mjs` | **reales** (Wikimedia) | métricas indicativas Top-1/Top-3 |

Las métricas de suites sintéticas NO deben citarse como precisión de producción.
