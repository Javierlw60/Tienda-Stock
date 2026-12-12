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

# evaluación con fotos REALES (Top-1/Top-3, falsas coincidencias fuertes,
# rechazos separados: prenda_nueva vs revisar_candidatos, tiempos)
node --import ./tests/ts-loader.mjs tests/eval-motor.mjs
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

`eval-motor.mjs` detecta automáticamente las fotos presentes y, si no hay
al menos 2, informa la limitación sin inventar métricas.

## Qué es sintético y qué no

| Suite | Imágenes | Sirve para |
|---|---|---|
| `test-motor.mjs` | sintéticas (generadas) | contratos de comportamiento y robustez |
| `rendimiento.mjs` | sintéticas + descriptores aleatorios | tiempos de extracción y escala |
| `eval-motor.mjs` | **reales** (Wikimedia) | métricas indicativas Top-1/Top-3 |

Las métricas de suites sintéticas NO deben citarse como precisión de producción.
