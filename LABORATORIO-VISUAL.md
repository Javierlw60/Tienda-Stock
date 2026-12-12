# Laboratorio visual experimental

Rama `trabajo/02a6-laboratorio-visual`, creada desde `trabajo/02-inventario` (`70bb0e7`).
El motor copiado es el de `trabajo/02a5-motor-visual-correcciones` (`dfebaac`), extractor 2.1.0, descriptor formato 3. No se fusionó esa rama y el ingreso de mercadería sigue con `motorVisual = null`.

## Cómo abrirlo

1. El Supabase local de Tienda-Stock tiene que estar en marcha. No se reinicia ni se borra desde aquí.
2. Aplicar una sola vez `app/supabase/migrations/0007_laboratorio_visual.sql` sobre esa base local. Agrega tablas y un bucket privado. No toca el stock ni las fotos que ya existen.
3. Desde esta rama, en `app/`:

```
npx next dev --hostname 127.0.0.1 --port 3010
```

El proceso necesita las variables de `app/.env.lab` y además `LABORATORIO_VISUAL=local`. `scripts/laboratorio/iniciar-app.ps1` las carga y usa el puerto 3000. Ese script detiene un Next anterior de Tienda-Stock.

4. Entrar como dueño en:

http://127.0.0.1:3010/app/laboratorio

Si la bandera no está o la URL de Supabase no es `127.0.0.1`, `localhost` o `::1`, la ruta responde 404. Un empleado autenticado vuelve al tablero.

## Cómo usarlo

Calibración y evaluación son dos conjuntos separados. Lo que confirmás en uno no se suma al otro.

- Registrá un modelo y marcá si entra al catálogo, si es un par parecido o si queda fuera.
- Sumá fotos con la cámara o desde la galería. El protocolo prevé 20 prendas, 4 fotos, 5 pares y 5 prendas fuera. El tope técnico es 30 modelos y 6 fotos, para poder corregir. No hay prendas cargadas de antemano.
- Consultá una foto nueva o una ya guardada. La búsqueda usa solo el conjunto elegido y solo los modelos que están en el catálogo.
- Ves hasta tres modelos distintos, la foto comparada y la similitud. No es una probabilidad.
- Confirmá cuál era o indicá que ninguna coincide. Recién ahí entra en las cuentas.
- Los tiempos de decodificación, extracción, búsqueda y total, la memoria del proceso y los cuadros que la pantalla pudo dibujar durante la espera quedan a la vista.

Las fotos de prueba van al bucket privado `laboratorio-visual`, en una carpeta por comercio. No reemplazan `app/tests/archivos/laboratorio` ni el bucket `prendas`.

## Pruebas

```
cd app
node --import ../motor-visual/tests/ts-loader.mjs tests/laboratorio-visual.mjs
```

El aislamiento por comercio está en `tests/laboratorio-aislamiento.sql`. Corre dentro de una transacción que hace `rollback`.

## Acceso desde el celular, para autorizar después

No hay túnel, ni cambio en Cloudflare, ni puertos públicos abiertos. PostgreSQL (55442), Studio (55443), Mailpit (55444) y analytics (55447) no se publican.

Hoy el navegador recibe `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55441`. En el teléfono, esa dirección es el propio celular, no esta computadora. Por eso un túnel que solo publique Next no alcanza para iniciar sesión.

Propuesta, cuando se autorice:

1. Cloudflare Tunnel publica únicamente el proceso de Next, como `https://lab.tiendas-stock.com.ar`.
2. Cloudflare Access queda delante, con la identidad del dueño. Sin esa puerta el nombre no responde.
3. Next, en el servidor, sigue hablando con Supabase en `http://127.0.0.1:55441`. El teléfono no abre 55441.
4. El navegador del teléfono necesita llegar a Auth, REST y Storage. El camino previsto es un proxy del mismo Next, en el mismo nombre y detrás de Access, hacia Kong local. No se crea un subdominio abierto para Studio ni para Postgres.
5. `origenSolicitud` ya respeta `x-forwarded-proto: https` cuando el host no es local. Las redirecciones de login no se fuerzan a `http://127.0.0.1` en ese caso.
6. La bandera `LABORATORIO_VISUAL=local` no se enciende en producción. Un acceso por el túnel exigirá una bandera distinta, revisada en ese momento, y seguirá exigiendo sesión de dueño.
7. Cookies de sesión, CORS y la cámara: la cámara entra por el selector del sistema (`capture`), que pide permiso en el momento. La PWA actual puede abrir la ruta cuando el origen sea el del túnel. Las fotos siguen privadas y con la política del comercio.

Hasta esa autorización, el laboratorio se usa en esta máquina.
