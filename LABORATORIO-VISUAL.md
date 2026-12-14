# Laboratorio visual experimental

Rama `trabajo/02a6-laboratorio-visual`, creada desde `trabajo/02-inventario` (`70bb0e7`).
El motor vigente en esta rama es el extractor 2.2.0, descriptor formato 4. La copia 2.1.0 quedó en `motor-visual/anterior/` para comparar. No se fusionó con el inventario y el ingreso de mercadería sigue con `motorVisual = null`.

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

## Acceso desde el celular

Cloudflare Access ya protege `https://lab.tiendas-stock.com.ar`. El túnel `tienda-stock-laboratorio` apunta a `http://127.0.0.1:3000` y sigue inactivo: no hay conector corriendo. PostgreSQL (55442), Studio (55443), Mailpit (55444) y analytics (55447) no se publican.

En esta máquina el navegador sigue usando `http://127.0.0.1:55441`. En el teléfono, el cliente de Supabase usa el origen de la página (`https://lab.tiendas-stock.com.ar`). Next reenvía solo estas rutas a Kong local:

- `/auth/v1` para iniciar y cerrar sesión, sin la API administrativa.
- `/rest/v1` solo sobre el esquema `public`.
- `/storage/v1/object` para leer, firmar y guardar fotos.

El proxy rechaza otro host, otro destino, la clave `service_role`, S3, la administración de baldes y las redirecciones. Las URLs firmadas que vería el celular salen por `https://lab.tiendas-stock.com.ar`, no por `127.0.0.1`. En el escritorio local siguen saliendo por el puerto 55441.

La cookie de sesión se llama `sb-tienda-stock-auth` en el servidor y en el navegador. Lleva `Secure` solo cuando `x-forwarded-proto` es `https`.

`LABORATORIO_VISUAL=local` sigue exigiendo que la URL interna sea el Kong de esta máquina. Además, la ruta del laboratorio solo responde en `localhost`, `127.0.0.1` o `lab.tiendas-stock.com.ar`. Un proyecto `supabase.co` no la habilita. Sigue haciendo falta sesión de dueño. La cámara y la galería siguen en el selector del sistema.

### Activar el túnel, cuando se autorice

No pegar el token en Cursor, en archivos, en la documentación ni en GitHub. No ejecutar `cloudflared service install`.

Con el laboratorio y Next ya iniciados, en una terminal nueva:

```
& "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel run --token <TOKEN>
```

El token se copia en ese momento desde el túnel `tienda-stock-laboratorio` de Zero Trust. El proceso queda en primer plano. Ctrl+C lo detiene. El celular entra por `https://lab.tiendas-stock.com.ar`, pasa el PIN de Access y usa la misma aplicación.
