# Asistente experimental de identificación

Integración de laboratorio del motor de la Fase 2A.13. No crea productos,
no reemplaza el ingreso y queda apagado si `ASISTENTE_EXPERIMENTAL` no vale `1`.

## Arquitectura

El navegador prepara una copia JPEG de hasta 1400 px en el lado mayor. La foto
original no se modifica y sigue disponible para Forma y para el guardado.

Next.js recibe esa copia en `POST /api/asistente/sugerir`, con la sesión del
comercio. Solo responde si el comercio está en `ASISTENTE_COMERCIOS`. El
adaptador valida formato, tamaño y dimensiones, y reenvía los bytes a
`http://127.0.0.1:18768/sugerir`. El plazo externo es de 1500 ms. Una respuesta
tardía no se muestra.

El trabajador Python carga el modelo una sola vez. Atiende una inferencia por
vez y rechaza la siguiente con `ocupado`. No abre la base comercial, no guarda
la foto y no escucha fuera de `127.0.0.1`. El puerto 18767 queda reservado a
las métricas del túnel y no se usa.

## Recursos

| Recurso | Ubicación | Git |
| --- | --- | --- |
| Catálogo 1.0.0, índice y vectores | `asistente/recursos/` | Sí |
| Licencia Apache 2.0 de Marqo | `asistente/recursos/Apache-2.0.txt` | Sí |
| Pesos `open_clip_model.safetensors` | ruta de `ASISTENTE_PESOS` | No |
| Entorno Python y `marqo-libs` | rutas ya usadas por Forma | No |

Los hashes del índice coinciden con la investigación: catálogo
`b923caf3…`, vectores `e622aafd…` y pesos `88908200…`. El modelo es
Marqo-FashionSigLIP, Apache 2.0. No se volvieron a descargar los pesos.
Las fotos de evaluación no entran al repositorio.

El catálogo tiene 61 tipos, 4 variantes y 65 vectores de 768 dimensiones.
Permanece separado del inventario. No hay migración nueva.

## Entorno verificado

Python 3.12.10, PyTorch 2.10.0+cpu, Torchvision 0.25.0+cpu, timm 1.0.24,
Pillow 13.0.0, NumPy 2.5.5 y Safetensors 0.8.0. El intérprete es el de
`work\env\Scripts\python.exe` de la investigación. No se instaló otro modelo.

## Arranque y recuperación

Desde `D:\Proyectos\Tienda-Stock-wt-02a6`:

```powershell
powershell -File scripts\laboratorio\iniciar-asistente.ps1
powershell -File scripts\laboratorio\estado-asistente.ps1
powershell -File scripts\laboratorio\detener-asistente.ps1
```

El script crea en `app/.env.lab`, si faltan, `ASISTENTE_EXPERIMENTAL=1`,
el comercio de prueba, el puerto 18768, el secreto y las rutas locales.
Después hay que reiniciar Next.js con `iniciar-app.ps1` para que lea esas
variables. Sin ellas, el ingreso tradicional no cambia.

`-DemoraMs` solo sirve para medir el vencimiento. El arranque normal no lo usa.

Si faltan el intérprete o los pesos, el script se detiene y el ingreso manual
sigue. Para apagar la prueba, poner `ASISTENTE_EXPERIMENTAL=0` y reiniciar
Next.js. No hace falta borrar datos ni tocar Forma.

## Lo que sugiere y lo que no

Muestra hasta tres nombres, con categoría y subcategoría del catálogo. No
muestra puntajes. Al aceptar, copia el nombre solo si el campo está vacío.
La categoría del comercio se completa solo si ya existe una igual, y también
solo si el campo está vacío. No infiere talle, marca, precio, cantidad,
material, modelo comercial ni género. No guarda la mercadería.

## Medición del 21/12/2026

Con el modelo ya cargado, la inferencia de las fotos de evaluación quedó
entre 94 y 150 ms. El adaptador autenticado, medido en el navegador, tardó
196 a 230 ms. El arranque en frío del trabajador fue de unos 6,5 s. La
memoria de trabajo del asistente fue de aproximadamente 991 MiB. Forma,
después de una segmentación, llegó a unos 2,1 GiB. Los dos procesos pueden
convivir, pero juntos superan 3 GiB. La primera llamada inmediatamente
después de un arranque llegó a 7 s una vez; las siguientes volvieron a
cerca de 100 ms.

Una solicitud vencida devolvió `tiempo_agotado` a los 1547 ms y la siguiente,
mientras el trabajador seguía ocupado, devolvió `ocupado`. No hay reintentos
automáticos.
