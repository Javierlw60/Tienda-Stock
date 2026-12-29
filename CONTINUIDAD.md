# Continuidad de Tienda-Stock

Documento de traspaso después de la consolidación del 29 de noviembre de 2026.
No contiene credenciales.

## Qué es Tienda-Stock

Tienda-Stock es una aplicación independiente para tiendas de ropa. Una sola
aplicación atiende a muchas tiendas: cada tienda es un tenant con su stock, sus
empleados y sus datos. No comparte código, base ni configuración con otros
proyectos de esta computadora.

El producto previsto cubre ingreso de prendas por foto, ventas, reportes,
alertas y fiscalidad. La Fase 1 dejó listos el registro con confirmación por
correo, el inicio y el cierre de sesión, el onboarding del dueño, los empleados
y el esquema multi-tenant. La Fase 2, con el motor visual y el stock, no está
empezada.

## Stack

La aplicación vive en `app/` y se ejecuta desde ahí.

- Next.js 15.5.29, App Router
- React 19.1
- TypeScript 5, con `target` ES2020
- Tailwind CSS 4
- Supabase Auth y PostgreSQL, mediante `@supabase/supabase-js` y `@supabase/ssr`
- ESLint 9

Los requisitos de producto siguen en `PLAN.md`, `ESQUEMA-DATOS.md` y
`WIREFRAMES.md`, en la raíz. Esta consolidación no los modificó.

## Estructura definitiva

```
D:\Proyectos\Tienda-Stock\
  PLAN.md
  ESQUEMA-DATOS.md
  WIREFRAMES.md
  CONTINUIDAD.md
  .gitignore
  app\
    package.json
    package-lock.json
    .env.example          plantilla ficticia, ahora visible para Git
    .env.local            solo local, ignorado
    middleware.ts
    app\
      page.tsx            landing pública, ruta /
      login\
      registro\
      onboarding\
      api\register\
      api\employees\
      app\                zona privada, ruta /app
        page.tsx          dashboard
        ingreso\ stock\ ventas\ devoluciones\
        reportes\ empleados\ configuracion\
        layout.tsx
        Sidebar.tsx
    lib\
    public\
    supabase\migrations\0001_init.sql
```

Hay una sola aplicación activa. `app/proyecto-stock` ya no forma parte del
árbol de trabajo. Los documentos de producto están una sola vez, en la raíz.

## Commit de origen

`141be2b7c2021a0237347b5e26a4905513eb28f7`

Mensaje: Fase 1: registro, login, onboarding, empleados, esquema multi-tenant.

Después de `git fetch origin`, `main`, `HEAD` y `origin/main` seguían en ese
commit. El árbol estaba limpio.

## Ramas

Ambas se crearon en local, desde ese commit. No se hizo push ni merge.

- Respaldo: `respaldo/141be2b-pre-consolidacion`
- Trabajo: `trabajo/consolidacion-copias`

La consolidación estructural quedó aprobada y se publicó solo la rama
`trabajo/consolidacion-copias`, en el commit `ad1f630`. `main` no se modificó.
La rama de respaldo sigue únicamente en esta máquina. La rama activa de la
Implementación 02 es `trabajo/02-laboratorio`, creada desde `ad1f630`, y
todavía no tiene commit ni push.

## Respaldo externo

Directorio: `D:\Proyectos_respaldos\Tienda-Stock\2026-11-29-141be2b`

Quedó fuera del repositorio Git. Contiene:

- `implementacion-principal`: código de `app`, sin `node_modules`, `.next`,
  `proyecto-stock`, `.openclaw`, `.env.local` ni comprimidos.
- `implementacion-anidada`: código de `app/proyecto-stock`, sin `node_modules`
  ni `.next`.
- `raiz`: documentos y metadatos de la raíz, incluido el `package-lock.json`
  vacío que después se retiró del árbol activo.
- `comprimidos`: los cuatro tar.gz originales.
- `secretos`: copia de `app/.env.local`.
- `agentes-mimo`: `AGENTS.md`, `SOUL.md`, `IDENTITY.md`, `TOOLS.md`, `USER.md`,
  `HEARTBEAT.md` y `.openclaw`.
- `MANIFEST-SHA256.txt` y `LEEME.txt`.

Integridad: 111 archivos, 0 diferencias. Cada copia se volvió a hashear con
SHA-256 y coincidió con el origen. Una segunda comprobación, con `Get-FileHash`,
confirmó los cuatro comprimidos, `.env.local`, la landing, el dashboard
anidado, el registro de ambas copias y `0001_init.sql`.

Los tres `Tienda-Stock.tar.gz` son el mismo archivo:

`3df1e2c5cf9a482d127084d5f4dc3cb921b6cb59577f4228e75d41386a1d1789`

`mimoclaw_workspace (4).tar.gz`:

`dcd7d04f8448937da23a83848fb1754b5c8cbd95df5b49459d81065a54b355d2`

La copia de `.env.local` conserva el archivo original en `app/.env.local`.
La carpeta `secretos` solo permite acceso a la cuenta actual y a SYSTEM.
No está en Git. Este documento no reproduce sus valores.

## Resultado de la consolidación

Aprobada como estructura. Quedó una sola aplicación en `app/`, con la landing
pública en `/` y el dashboard privado en `/app`. Se retiró `app/proyecto-stock`,
los comprimidos redundantes y los archivos de MiMo Claw. `0001_init.sql` no se
sustituyó. El respaldo previo a esa consolidación no se sobrescribió.

## Estado de la Fase 1

Parcial. Existen las pantallas de registro, login y onboarding, la API de
empleados y la migración `0001_init.sql`. El README de `app/` ya no dice que
la fase está completa.

La consolidación no cerró el aislamiento de escritura, el cierre de sesión,
los roles ni la confirmación por correo.

## Confirmación de email

`PLAN.md` pide este orden: registro, correo de confirmación, botón del correo
y después onboarding.

La copia que estaba en ejecución usaba `auth.admin.createUser` con
`email_confirm: true`. Eso marca el email como confirmado y no envía correo.
La pantalla de éxito decía que el correo había salido.

La copia anidada usaba `email_confirm: false` y un comentario que atribuía a
ese flag el envío del correo. Ese comentario no es correcto.
`auth.admin.createUser` escribe `email_confirmed_at` cuando el flag es `true`.
Con `false` el usuario queda sin confirmar, pero la llamada de administración
no dispara el mailer.

El correo de Supabase Auth sale por uno de estos caminos:

- `auth.signUp`, si el proyecto tiene activada la confirmación de email.
- `auth.admin.inviteUserByEmail`.
- `auth.resend`.
- `auth.admin.generateLink`, que devuelve el enlace para enviarlo por un
  proveedor propio.

Para completarlo también hacen falta SMTP, Site URL, Redirect URLs, la
plantilla con `{{ .ConfirmationURL }}` y una ruta de la app que reciba el
enlace y lleve al onboarding. El alta actual crea el tenant y el perfil del
dueño antes de cualquier confirmación. Mover esa creación a después del click
cambia el flujo de autenticación, así que quedó pendiente.

En esta etapa se mantuvo `email_confirm: true`. La respuesta al navegador ya no
incluye el mensaje interno de Auth. La pantalla de éxito ahora dice que ya se
puede iniciar sesión, que es lo que el código hace. No se creó ninguna cuenta
ni se envió ningún correo.

## Compilación

`lib/vision.ts` usa literales `bigint` (`0n`, `1n`). Con `target` ES2017,
`tsc` rechaza esa sintaxis (TS2737) y `next build` se detiene en el chequeo de
tipos, aunque el algoritmo no se ejecuta en la Fase 1.

La corrección aplicada es cambiar `compilerOptions.target` a ES2020 en
`app/tsconfig.json`. ES2020 es el estándar que incorpora los literales bigint.
El archivo sigue con `noEmit: true`: Next.js 15 emite con SWC, no con `tsc`.
Los navegadores que Next 15 toma por defecto (Chrome, Edge y Firefox 111+,
Safari 16.4+) ya implementan bigint. No se reescribió `dHash`, `hamming` ni
el resto del reconocimiento visual, y no se avanzó la Fase 2.

Validación 01.1, 29 de noviembre de 2026, después del cambio de target:

- `npx tsc --noEmit`: pasa. El primer intento reutilizó `tsconfig.tsbuildinfo`
  generado con ES2017; al descartar ese caché, el comando termina sin errores.
- `npx eslint .`: pasa.
- `npm run build`: pasa en una copia aislada, con variables ficticias y sin
  `.env.local` real. Genera las 18 páginas, incluida `/`, `/login`, `/registro`
  y `/app`.

El servidor de desarrollo quedó en `http://127.0.0.1:3000`, con las tres
variables de Supabase forzadas a valores ficticios. En ese entorno se pueden
recorrer la landing, el login y el registro, y comprobar que `/app` y
`/onboarding` redirigen a `/login`. No se puede iniciar sesión, crear una
tienda ni escribir en Supabase.

## Pruebas de la consolidación

Hechas el 29 de noviembre de 2026, antes de corregir el target.

- Estructura: una sola app en `app/`. No quedan imports hacia `proyecto-stock`.
- `npx tsc --noEmit`: falló en `lib/vision.ts` por literales bigint con target
  ES2017.
- `npx eslint .`: pasó.
- `npx next build`, en una copia temporal: webpack compiló y el chequeo de
  tipos se detuvo en el mismo error.
- Servidor de verificación en `http://127.0.0.1:3010`, con variables ficticias
  apuntando a `http://127.0.0.1:9`. No se usó el proyecto Supabase remoto.
  - `GET /` responde 200 y muestra la landing «Tu tienda, controlada».
  - `GET /login` responde 200.
  - `GET /registro` responde 200 y muestra el formulario.
  - Enviar el login vacío no sale de `/login`: el navegador exige el email.
  - `GET /app` responde 307 hacia `/login`.
  - `GET /onboarding` responde 307 hacia `/login`.
- El dashboard no se abrió en el navegador. Su layout exige sesión y no se
  inició ninguna. El archivo `app/app/app/page.tsx` es el tablero recuperado
  (Ingreso, Stock, Ventas, Reportes y estado del sistema). `app/app/page.tsx`,
  la landing, no se modificó. Son pantallas distintas.
- No se ejecutó `POST /api/register`.

El servidor original del puerto 3000 no se detuvo ni se reconstruyó.

## Hallazgos de la auditoría

Siguen abiertos salvo donde se indica. Las correcciones de seguridad no se
hicieron en esta etapa.

- C1. Crítico. Un empleado puede convertirse en dueño. La política `users_own`
  es `FOR ALL`. Sigue en `app/supabase/migrations/0001_init.sql`.
- C2. Crítico. Un miembro puede borrar la tienda. La política de `tenants`
  también es `FOR ALL`. Sigue en la misma migración.
- C3. Crítico. El trigger `marcar_pieza_vendida` es `SECURITY DEFINER` y no
  filtra el tenant, así que una venta puede marcar como vendida una prenda de
  otra tienda. Sigue en la misma migración.
- A1. Alto. El alta no es una transacción: crea el usuario de Auth, después el
  tenant y después el perfil. Si falla a mitad, quedan restos. En esta etapa
  el navegador dejó de recibir el error interno. La atomicidad sigue pendiente.
- A2. Alto. La pantalla prometía un email que el código no envía. La promesa
  visible se retiró. El envío real queda para la etapa de autenticación.
- A3. Alto. `/app` mostraba otra landing. Resuelto en el árbol de trabajo: esa
  ruta ahora tiene el dashboard de la copia anidada. La landing pública sigue
  en `/`.
- A4. Alto. No hay cierre de sesión. No existe `signOut`. Sin cambios.
- A5. Alto. El menú no distingue roles. Sin cambios.
- A6. Alto. Un empleado puede ver y editar datos fiscales porque `tenants` es
  `FOR ALL` y `/onboarding` no mira el rol. Sin cambios.

También siguen abiertos, y fuera de esta etapa: M1 modo oscuro con el cuerpo en
negro, M2 título «Create Next App» e `lang="en"`, M3 landing sin tildes y con
funciones todavía no construidas, M4 PWA sin iconos ni service worker, y B1 el
código de prenda `max+1` sin bloqueo. El bloqueo de tipos de `vision.ts` se
resolvió con `target` ES2020, sin implementar el reconocimiento.

## Problemas de seguridad pendientes

C1, C2, C3 y A6 quedaron cerrados en la Implementación 03. A1, A2, A4 y A5
quedaron cerrados en las Implementaciones 04 y 05. B1 quedó cerrado en la
Implementación 06 con un contador por tienda. `0001_init.sql` no se sustituye.

## Registro y confirmación por correo

La Implementación 04 lo cerró en el laboratorio. `POST /api/register` usa
`signUp` y no confirma la cuenta. La tienda se crea después, en
`public.completar_registro()`, cuando el correo ya está confirmado. La función
es idempotente. Los correos salen por Mailpit, en el puerto 55444, con enlaces
hacia `/auth/confirmar`.

## Laboratorio local

La Implementación 02 dejó un Supabase local exclusivo, `tienda-stock-lab-local`,
sin vínculo con el proyecto remoto. El detalle de puertos, comandos, datos
ficticios y resultados está en `LABORATORIO.md`.

`0001_init.sql` se aplicó tal cual. C1, C2, C3 y A6 se reprodujeron con Auth
real en el laboratorio y quedaron corregidos en la Implementación 03.

## Seguridad de roles

La Implementación 03 corrigió C1, C2, C3 y A6 en
`app/supabase/migrations/0002_seguridad_roles.sql`, sin tocar `0001_init.sql`.
Los datos fiscales y del local pasaron a `tenant_privado`, visible y editable
solo por el dueño. Las políticas `FOR ALL` se reemplazaron por operación y rol.
Las seis funciones `SECURITY DEFINER` quedaron con `search_path` fijo y las
operaciones cruzadas rechazan prendas de otra tienda. `anon` y `authenticated`
ya no tienen `TRUNCATE`.

La regla de firewall de los puertos 55441–55447 se creó manualmente como
administrador. Esos puertos responden en esta máquina y Mailpit abre en Edge.
El bloqueo desde otros equipos de la red todavía no fue verificado. El CLI
sigue publicando esos puertos en `0.0.0.0`.

## Autenticación, onboarding y empleados

Las Implementaciones 04 y 05 quedaron en `app/supabase/migrations/0003_registro_y_acceso.sql`
y en la aplicación. No se modificaron `0001_init.sql` ni `0002_seguridad_roles.sql`.

- El alta no crea tiendas ni perfiles antes de confirmar el correo. Un reintento
  no duplica el comercio. El registro limita intentos y no devuelve errores
  internos al navegador.
- Hay cierre de sesión, recuperación de contraseña e invitación de empleados por
  el correo local. Un usuario desactivado no conserva la sesión.
- El onboarding del dueño tiene cuatro pasos: titular y local, condición fiscal,
  coeficiente y recargos, y la primera prenda. El último paso permite continuar
  más adelante. No carga prendas ni usa el motor visual.
- El dueño invita, edita y desactiva empleados. No puede desactivar su propia
  cuenta si dejaría el comercio sin un dueño activo. El empleado no cambia de
  rol ni de tienda.
- El menú, las rutas `/app/empleados`, `/app/configuracion` y `/app/reportes`,
  la API y la base distinguen al dueño del empleado.

Playwright terminó con 24 pruebas aprobadas. TypeScript y ESLint pasaron. El
build de producción se hizo en una copia aislada, contra `http://127.0.0.1:55441`.

## Diseño, PWA y código de prenda

La Implementación 06 dejó un tema claro, con tipografía Geist y la percha como
marca. El modo oscuro automático se retiró. El panel definitivo usa un menú violeta (`#32275F`) y superficies blancas.
Las siluetas de prenda se retiraron. En el laboratorio no hay fotos de remera,
pantalón ni campera, así que el panel muestra un recuadro neutro. Las fotografías
reales se incorporan en la Fase 2, con miniaturas más grandes y adaptación móvil.
Los números del dashboard salen de las prendas y las cuentas de la tienda. No se
inventan ventas.

La PWA tiene manifest, iconos y un service worker que solo guarda páginas
públicas. No guarda `/app`, `/api`, `/auth`, cookies ni datos fiscales. No hay
cola offline de ventas: eso corresponde a la Fase 3.

`app/supabase/migrations/0004_codigo_atomico.sql` reemplaza el `max+1` por un
contador bloqueado por tienda. Los códigos existentes se conservan y la
numeración automática sigue desde 1000. Dos altas simultáneas recibieron
números distintos.

Playwright terminó con 27 pruebas aprobadas. TypeScript y ESLint pasaron. El
build de producción se hizo en una copia aislada, contra `http://127.0.0.1:55441`.

## Pendiente de la Fase 1

Quedan fuera de esta etapa la integración continua, los entornos de prueba y
producción, y un correo transaccional fuera del laboratorio. No se publican ni
se despliegan desde aquí.

## Decisiones de producto

Quedaron escritas en `PLAN.md` y no se implementan desde esta etapa.

- Fase 2, inventario inteligente. La referencia visual es Style at Scale / Browns,
  de Cyberbells: fotos naturales, ficha, filtros, vista de fotos y vista de tabla.
- Fase 2B, vidriera digital inteligente. Una sola carga publica las prendas cuando
  la vidriera está habilitada. Se pueden ocultar, destacar y ordenar. Precio y
  disponibilidad se sincronizan. Incluye estados de disponibilidad, fecha de
  reposición, avisos de WhatsApp, demanda insatisfecha y un WhatsApp Business
  por comercio.
- Fase 2C, Portal Digital. Tienda-Stock es la fuente del inventario. El vínculo
  es voluntario y solo comparte datos comerciales autorizados, por una API, con
  bases separadas. No se comparten costos, márgenes, empleados ni datos fiscales.
  Portal Digital no se modifica desde este repositorio y tendrá su propio
  restyling, con referencia Sellzy Fashion Multivendor eCommerce.

## Inventario

La Fase 2 abre el ingreso y el inventario en `trabajo/02-inventario`. Cada unidad
física conserva su código. El modelo comercial y la variante de talle y color se
comparten cuando vuelve a entrar la misma prenda. Las fotos van al bucket privado
`prendas`, con miniatura para el tablero y una imagen más grande para la ficha.
Si no hay foto, el recuadro queda neutro.

La antigüedad se explica por los días en la tienda. No hay ventas, así que no
se presenta como rotación real. La vidriera, WhatsApp y Portal Digital no se
implementan. El visor de fotos queda listo para reutilizarse en la vidriera. El
modelo ya puede ocultarse, destacarse y anotar una reposición, sin publicarse.

El motor visual de MiMo no se toca. `app/lib/inventario/motor.ts` queda en null
hasta esa integración. `lib/vision.ts` no cambia.

El menú horizontal desaparece. En escritorio sigue el sidebar. Debajo de 1024 px
el acceso es un menú hamburguesa. El ingreso muestra la foto chica, con su
proporción, y los botones de cámara y galería sin desplazarse. En escritorio la
foto y el formulario van en dos columnas. Hay atajos de talle y color, texto
libre para otros valores, y las categorías ya cargadas se sugieren. El precio de
venta se muestra calculado con el coeficiente del local. El inventario usa
tarjetas más bajas, grilla de dos columnas en el celular y más columnas en
escritorio. Los filtros finos quedan plegados en el móvil. La vista de tabla
sigue. Si falta la foto, el recuadro dice «Sin foto» y no se inventa una imagen.

El laboratorio local tiene 18 prendas de demostración con fotos de Unsplash y
Pexels, documentadas en
`app/tests/archivos/laboratorio/PROCEDENCIA.txt`. Se cargan con
`scripts/laboratorio/cargar-demostracion.mjs`, que es idempotente y no borra
mercadería. Si una foto de ese catálogo falta en el almacenamiento local, la
vuelve a guardar. La prueba de inventario solo borra sus prendas de ensayo.
Quedan en el laboratorio para revisar el tablero, el inventario y la ficha. No
se tocó Supabase remoto ni datos reales.

Los nombres del catálogo describen la fotografía visible. Si una foto muestra
varias prendas distintas, se reemplaza. Si el nombre no coincide con lo que se
ve, se corrigen el nombre, la categoría y el color sin cambiar códigos,
cantidades, precios ni el historial. La carga vuelve a alinear esos datos y
solo reescribe la foto cuando el archivo cambió.

## Evidencias

Cada intervención nueva guarda sus capturas en una carpeta propia, sin pisar
las anteriores:

`evidencias/laboratorio/capturas/NNN_AAAA-MM-DD_HH-mm/`

La hora es la de Argentina. La primera carpeta es `001`. Adentro van
`00_RESUMEN.md` y las capturas de esa pasada. El resumen indica rama, commit,
fecha, cambios y pruebas. Esta convención vale para las intervenciones que
sigan.

Dominio comercial elegido: `tiendas-stock.com.ar`. Falta confirmar la activación.
No se contrató ni se apuntó.

## Próxima implementación

El laboratorio visual de la rama `trabajo/02a6-laboratorio-visual` permite
probar el motor con prendas reales. El ingreso comercial sigue manual. Después
siguen la Fase 2B, con vidriera automática y WhatsApp por comercio, y la Fase
2C, con Portal Digital. No se fusiona con `main` desde esta etapa.

## Laboratorio visual 2A.6

Hecho el 12 de diciembre de 2026 sobre `trabajo/02-inventario` (`70bb0e7`).
El motor se copió desde `dfebaac` (`motor-visual/2.1.0`, formato 3), sin fusionar
`trabajo/02a5-motor-visual-correcciones`. `motorVisual` sigue en null.

La ruta local es `/app/laboratorio`, solo con `LABORATORIO_VISUAL=local` y
Supabase en localhost. Calibración y evaluación se registran por separado.
Las fotos de prueba van a un bucket propio. El detalle de uso y la propuesta
para el celular, todavía sin túnel ni Cloudflare, están en `LABORATORIO-VISUAL.md`.

La integración al inventario comercial no está hecha y no queda autorizada.

## Protocolo de sincronización

En cada etapa, antes de editar:

1. `git fetch origin`.
2. Comparar `HEAD`, `main` y `origin/main`.
3. Revisar `git status`.
4. Si el árbol está limpio y la rama local solo está atrasada, `git pull --ff-only`.
5. Si hay cambios locales o las ramas divergieron, detenerse.

No usar `git reset --hard`, `git clean` ni `push --force`. No hacer push ni
merge a `main` sin aprobación. No commitear `.env.local`, comprimidos,
`node_modules`, `.next` ni notas de laboratorio.

`main` y `origin/main` siguen en `141be2b`. `trabajo/02-laboratorio` y
`trabajo/03-seguridad` ya están publicadas. `0001_init.sql` no se edita.

## Cierre del 12 de diciembre de 2026

Hora local del cierre: 21:08. No se abrió otra fase. No se fusionó ninguna rama
y no se modificó `main`.

### Ramas

Local y remoto coinciden. Ningún worktree tenía cambios pendientes.

| Rama | Commit | Worktree |
|---|---|---|
| `main` | `141be2b7c2021a0237347b5e26a4905513eb28f7` | no está checked out |
| `trabajo/02-inventario` | `70bb0e76e64a6ef16477c58796763f42cd6143cc` | `D:\Proyectos\Tienda-Stock` |
| `mimo/02-motor-visual` | `a71af91c7f168c87f9dddf11003cb88f0666ad99` | no está checked out |
| `mimo/02-motor-visual-validacion` | `05acbf225ed48fcd96b53a300af682ffd1308277` | no está checked out |
| `mimo/03-motor-visual-definitivo` | `c9a4dbc186dce67ad516ad74fe8edf082de9de63` | `D:\Proyectos\Tienda-Stock-wt-mimo3` (HEAD suelto) |
| `auditoria/02a4-motor-visual` | `e4394b240781f1e1e7176e85dfd1f5f2b61fbf6f` | `D:\Proyectos\Tienda-Stock-wt-auditoria` |
| `trabajo/02a5-motor-visual-correcciones` | `dfebaac4811ba0cbbf05d7c13e4e53d4c8890014` | `D:\Proyectos\Tienda-Stock-wt-02a5` |
| `trabajo/02a6-laboratorio-visual` | el commit de este cierre | `D:\Proyectos\Tienda-Stock-wt-02a6` |

El commit anterior de esta rama, antes de este documento, es
`b69acdab2c6770933b2963e0a401e58188230c3a`.

### Qué quedó aceptado

El propietario revisó el tablero, el ingreso, el laboratorio visual, el
inventario, los empleados y la configuración. Tienda Alfa seguía con 29 prendas
en stock y 3 personas con acceso. El reconocimiento sigue desconectado del
ingreso. El laboratorio visual queda como herramienta experimental. No está
aprobado para producción. Faltan las pruebas con prendas físicas y con el celular.

### Laboratorio y puertos

Al cierre, Docker Desktop estaba en marcha. El proyecto
`tienda-stock-lab-local` tenía sus contenedores activos y estos volúmenes:

- `supabase_db_tienda-stock-lab-local`
- `supabase_storage_tienda-stock-lab-local`

Migraciones aplicadas en esa base: `0001` a `0007`. La `0007`
(`laboratorio_visual`) está en esta rama y en la base actual. No está en
`trabajo/02-inventario`. No se resetea la base para emparejarlas.

El puerto 3010 servía el laboratorio visual en
http://127.0.0.1:3010/app/laboratorio . El puerto 3000 no estaba en uso.
Después del respaldo verificado, los Next.js de Tienda-Stock y el Supabase de
este laboratorio se detienen conservando los volúmenes.

### Cómo reanudar

1. Docker Desktop en marcha.
2. Desde `D:\Proyectos\Tienda-Stock-wt-02a6`:

```
powershell -File scripts\laboratorio\iniciar.ps1
powershell -File scripts\laboratorio\iniciar-app.ps1
```

El primero levanta el mismo proyecto `tienda-stock-lab-local` sin borrar
volúmenes. El segundo abre la aplicación en http://127.0.0.1:3000 y define
`LABORATORIO_VISUAL=local`. El laboratorio queda en
http://127.0.0.1:3000/app/laboratorio .

Para el inventario comercial, sin el laboratorio visual, el mismo `iniciar.ps1`
puede correrse desde `D:\Proyectos\Tienda-Stock` y después
`scripts\laboratorio\iniciar-app.ps1` de esa rama. Ese script no enciende la
ruta del laboratorio.

Para detener, `scripts\laboratorio\detener.ps1`. No usar `docker compose down -v`,
`docker volume prune` ni `supabase db reset`.

### Respaldo de esta jornada

Carpeta nueva, sin pisar `2026-11-29-141be2b`:

`D:\Proyectos_respaldos\Tienda-Stock\2026-12-12_21-08`

Ahí están el volcado de PostgreSQL, el tar del volumen de Storage, la copia del
bundle de MiMo, `env.lab` y el manifiesto con SHA-256. `env.lab` no se publica.
El bundle de Git se regenera después de este commit para incluirlo. Su hash
queda en `MANIFIESTO.txt` de esa carpeta.

SHA-256 del volcado `postgres-laboratorio.dump`:
`06E1CCCB118E5672D963256553B9590F399FA770896E1394FFC96E9768D8598D`

SHA-256 del archivo `storage-laboratorio.tar`:
`B84BEA9EC10692707DF2D1CCED7B9BC39D7510C32E4103BD52560DBDD006E000`

SHA-256 de la copia de `tienda-stock-fase-2a.3.bundle`:
`AACE78BEF4E3B1A139EA0EB8D1C97046D76D8434C884642EBCD8E0D7A88C6E40`

`pg_restore --list` leyó el volcado y mostró `auth`, `storage`, tiendas,
usuarios, piezas, modelos, variantes, movimientos, fotografías y las tablas del
laboratorio visual. No se restauró sobre la base actual. La restauración
completa todavía no fue probada.

El original de MiMo sigue en
`C:\Users\serme\Downloads\tienda-stock-fase-2a.3.bundle`.

### Cloudflare

Dominio `tiendas-stock.com.ar`, vencimiento 30/11/2027, plan gratuito.
DNS en NIC Argentina: `jerry.ns.cloudflare.com` y `ziggy.ns.cloudflare.com`.
La última comprobación dejó la propagación pendiente. No se crearon túneles,
registros ni publicaciones. El subdominio previsto, cuando se autorice, es
`lab.tiendas-stock.com.ar`.

### Próxima jornada

1. Verificar este respaldo y que las ramas sigan en los commits de arriba.
2. Comprobar si el dominio ya propagó en Cloudflare.
3. Reiniciar el laboratorio con los scripts de arriba, sin borrar volúmenes.
4. Preparar el acceso móvil con Cloudflare Access y Tunnel.
5. Resolver el proxy de Supabase local a través de Next.js.
6. Verificar autenticación, cookies, almacenamiento privado, aislamiento entre
   comercios y permiso de cámara.
7. Probar desde un celular físico.
8. Incorporar fotografías reales al laboratorio visual.
9. Ejecutar el protocolo de reconocimiento y la evaluación independiente.
10. Decidir mejoras del motor con esa evidencia.
11. No integrar el motor al inventario hasta una autorización expresa.

Mejoras visuales anotadas y no hechas: menú lateral fijo al desplazarse, mejor
uso del tablero, presentación de las fotos del inventario, ergonomía del
laboratorio en el celular y consistencia de los componentes.

### Pendientes que ya estaban

El parecido entre prendas distintas sigue alto. La remera estampada con otro
brillo puede quedar detrás del short. No hay porcentajes de producción. El
conjunto físico de 20 prendas no se cargó.

## Fase 2A.7 — Acceso móvil seguro (13/12/2026)

Rama nueva: `trabajo/02a7-acceso-movil-seguro`, creada desde
`e8a7db32f74c62563af2e0d06c2f08b49a131e54`. `trabajo/02a6-laboratorio-visual`
sigue en ese commit. No se fusionó nada con `main` ni con el inventario.

Worktree: `D:\Proyectos\Tienda-Stock-wt-02a6`.

El laboratorio local se reanudó con los volúmenes existentes. Tienda Alfa sigue
con 29 prendas en stock, 3 personas y 18 fotografías. Tienda Beta sigue con 3
prendas. Las migraciones locales llegan a `0008`. No se reseteó la base ni se
tocó Supabase remoto.

### Qué cambió

El celular ya no necesita abrir `127.0.0.1:55441`. Si la página está en
`lab.tiendas-stock.com.ar`, el navegador habla con ese mismo origen. Next
reenvía Auth, REST y Storage de objetos hacia Kong en `127.0.0.1:55441`.
El escritorio local sigue usando el puerto 55441 directo.

La clave administrativa no atraviesa el proxy. Tampoco Studio, Postgres,
Mailpit, analytics, S3 ni la API admin de Auth. Las cookies de sesión usan el
mismo nombre en el servidor y en el navegador, y llevan `Secure` solo bajo
HTTPS. Las fotos firmadas del celular salen por el origen de la página.

La migración `0008` hace que los triggers de fotos y pruebas del laboratorio
puedan comprobar el comercio. Antes una carga de fotografía fallaba con
permiso denegado, aunque el aislamiento por RLS siguiera activo. El algoritmo
del motor no se modificó.

### Laboratorio y túnel

Next está en `http://127.0.0.1:3000` con `LABORATORIO_VISUAL=local`.
Supabase local está en marcha y los otros laboratorios Docker no se detuvieron.

`cloudflared` 2026.12.0 está instalado en
`C:\Program Files (x86)\cloudflared\cloudflared.exe`. No hay servicio de
Windows ni conector activo. El túnel sigue apagado.

Para activarlo después, con Next y el laboratorio ya corriendo, y sin guardar
el token:

```
& "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel run --token <TOKEN>
```

El token se toma en ese momento del túnel `tienda-stock-laboratorio`. No se
pega en Cursor ni se versiona. No usar `cloudflared service install`.

### Próximo paso

Probar desde un celular físico, después de autorizar el túnel. No integrar el
motor al inventario. El parecido entre prendas distintas sigue pendiente y el
conjunto físico de 20 prendas no se cargó.

## Fase 2A.9 — Corrección del motor visual (13/12/2026)

Rama `trabajo/02a9-mejora-motor-visual`, creada desde
`69e600c081f8d0bea46dba239f7385abdf790a94` (`trabajo/02a7-acceso-movil-seguro`).
Esa rama y `trabajo/02a6-laboratorio-visual` no se movieron. No se fusionó
nada con `main`. `motorVisual` sigue en null. No hay migración nueva.

El túnel y Cloudflare no se tocaron. Next sigue en `http://127.0.0.1:3000`.
Las seis fotografías reales y las consultas ya guardadas se conservaron. Solo
se reescribieron los descriptores de esas fotos, de formato 3 a formato 4.
Siguen 32 piezas, 2 modelos de laboratorio y 6 fotos.

### Causa

En la consulta del celular, la remera correcta quedaba en 90 % y el bóxer
distinto en 80 %. El color ya los separaba (89 % contra 56 %). Estructura,
textura y paleta no. La estructura comparaba con coseno una grilla de color
medio: dos encuadres parecidos daban casi 100 % aunque el tono fuera otro.
La textura usaba el coseno de un histograma de bordes y el cuarto (silla,
piso, alacenas) se parecía tanto como la tela. La paleta dividía la distancia
por un techo que incluía los desvíos, así que dos fotos de interior no podían
bajar de alrededor de 90 %. Esos tres términos, con los pesos que ya había,
dejaban un piso cerca de 80 % para prendas distintas. El fondo verde de la
cocina también teñía el color de la remera. Subir el umbral no corregía esa
medida.

### Qué cambió

El extractor vigente es `motor-visual/2.2.0`, formato 4. `motor-visual/anterior/`
conserva el 2.1.0 y las pruebas lo ejecutan sobre los mismos píxeles.

La foto se recorta por color de las esquinas cuando hay una región grande que
toca el centro. Si el recorte no es confiable, se usa la imagen entera. El
color, la textura, la paleta, el pHash y la grilla se calculan sobre esa
región. La grilla guarda color y ocupación, y compara tono por celda en lugar
del coseno. La textura promedia la intersección de orientaciones y la de
variación local. La paleta compara solo las medias RGB, con negro contra
blanco como distancia máxima. Los pesos siguen en 0,105 / 0,28 / 0,175 /
0,14 / 0,30. Los umbrales siguen en 0,82 y 0,55, con margen 0,05. La
confirmación humana sigue obligatoria. No hay asociación automática.

### Comparación con las seis fotos

Dejar una foto afuera y buscarla entre las otras cinco. El primer número es
la misma prenda y el segundo es la otra.

| Consulta | Motor 2.1.0 | Motor 2.2.0 |
| --- | --- | --- |
| Bóxer 6879b85c | 91,7 / 79,1 | 77,6 / 51,5 |
| Bóxer 99cad94f | 90,6 / 78,3 | 78,0 / 54,3 |
| Bóxer afbe4579 | 91,7 / 80,3 | 78,0 / 56,6 |
| Remera 3e67b672 | 91,0 / 80,2 | 68,5 / 56,6 |
| Remera 778370f7 | 90,3 / 78,4 | 73,4 / 50,7 |
| Remera 0371b6ca | 91,0 / 80,3 | 73,4 / 55,0 |

La separación media pasó de 0,116 a 0,207. En las seis la prenda correcta
quedó primera y la distinta bajó. El puntaje de la prenda correcta también
bajó: el 91 % anterior incluía el cuarto. Estas dos prendas calibran el
cambio. No son una medida de precisión.

### Pruebas

Regresión de la auditoría: 20 de 20. Pruebas sintéticas del motor: 28 de 28.
La calibración contra el 2.1.0 pasó. Una remera y un pantalón del mismo azul
sintético piden revisión y no se deciden solos. La extracción sobre las fotos
guardadas tardó entre 89 y 271 ms. La búsqueda de miles de descriptores sigue
en milisegundos. No se repitió la auditoría general ni se tocó el inventario.

### Límites

El pHash sigue cerca del 50 % tanto en la prenda correcta como en la otra, y
no se le subió el peso. Dos prendas de color parecido y silueta parecida, por
ejemplo dos remeras grises, siguen fuera del alcance de estos descriptores.
Un embedding aprendido sería otra fase y no se instaló. El recorte depende de
que el fondo aparezca en las esquinas. La remera correcta más débil quedó en
68,5 %, todavía por encima del bóxer y por encima del umbral de revisión.

### Anotado y no hecho

El propietario aprobó conservar la identidad violeta (`#32275F`) en toda la
aplicación y usar una paleta multicolor distinta solo en el gráfico de stock
por categoría. Hoy ese gráfico usa violetas `#5B4BB5`, `#7A6AD4`, `#A394E6`
y `#C7BEF2`. No se cambió en esta fase.

No se inicia otra fase. El siguiente uso es repetir la prueba física desde el
celular, con las mismas fotos ya regeneradas. El conjunto de 20 prendas sigue
sin cargar. El motor no entra al ingreso de mercadería.

## Fase 2A.10.1 — Integridad del laboratorio (13/12/2026)

Rama `trabajo/02a10-1-integridad-laboratorio`, creada desde
`3e140132124bedf6c7cdbec53f10b2fcd3e5e344`. El extractor 2.2.0 no se modificó.
No hay modelo neuronal ni cambio de Cloudflare. `main` sigue igual.

### Confirmación en pantalla

Los botones de los candidatos compartían el estado de ocupado. Al guardar uno,
todos se veían apagados como si hubieran sido elegidos. Ahora solo el botón
pulsado dice «Guardando…» y después «Confirmado». Los demás quedan
deshabilitados, con su texto original. Una segunda pulsación no dispara otra
solicitud.

### Confirmación en PostgreSQL

La migración `0009` no reescribe consultas viejas. Al cerrar una prueba, el
modelo elegido tiene que estar entre los candidatos de esa misma consulta.
Sigue vigente que una prueba cerrada no se vuelve a cerrar y que un modelo de
otro comercio se rechaza.

Sobre el PostgreSQL local, dentro de una transacción que termina en rollback:

- Elegir el segundo candidato persiste ese identificador.
- Una segunda confirmación no cambia la fila.
- Un modelo del mismo comercio que no salió en la consulta se rechaza y la
  prueba sigue pendiente.
- Un modelo de otro comercio se rechaza.
- El otro comercio no lee ni cierra la consulta.
- El trigger rechaza una segunda escritura aunque se saltee la política de fila.
- Dos sesiones a la vez dejan una sola confirmación.

Quedaron 32 piezas, 6 fotos y las 7 consultas que ya estaban. En el navegador
se confirmó el segundo candidato de una consulta nueva: el botón dijo
«Confirmado» y el otro siguió en «Es este modelo», deshabilitado. Esa fila de
prueba se borró enseguida. Las fotos no se tocaron.

### Estadísticas

El Top-3 usaba cualquier candidato de la lista, y el motor puede devolver
cinco. Ahora mira solo los tres primeros. Las consultas guardadas no se
completaron ni se inventaron. Recalculadas desde el JSON original, la
calibración sigue en 4 confirmadas, 2 con el modelo en el primer puesto, 3
dentro de los tres primeros, 1 sin coincidencia y 0 errores. Ninguna tenía el
modelo elegido en el cuarto o quinto puesto, así que los números no cambian.
La evaluación sigue vacía.

## Cierre del 13/12/2026 y reanudación

Rama `trabajo/02a10-1-integridad-laboratorio`. Base funcional
`70844f49da00671527af9cea52171f943ece2030`. El worktree conserva el
nombre histórico `D:\Proyectos\Tienda-Stock-wt-02a6`. El siguiente
commit de cierre es exclusivamente documental.

### Estado conservado

- Cloudflare Access y Tunnel configurados para `lab.tiendas-stock.com.ar`.
  Acceso móvil privado aprobado. En el Samsung Galaxy S26 Ultra se probó
  físicamente la PWA instalada desde Google Chrome, la cámara y el guardado.
  El conector es temporal. El único destino es http://127.0.0.1:3000.
- Laboratorio local `tienda-stock-lab-local` con migraciones 0001–0009,
  32 piezas, dos modelos, seis fotos de referencia y siete consultas
  históricas (cuatro cerradas y tres pendientes). Se conservan las
  confirmaciones corregidas y el cálculo Top-3 limitado a tres posiciones.
  Motor matemático 2.2.0 congelado.
- Codex probó DINOv2 Small por separado en CPU. Los dos motores acertaron
  6/6 en el lote de calibración con la foto consultada excluida. Extracción
  mediana de 37,9 ms frente a 65,0 ms en la primera corrida. No demuestra
  superioridad con fotos inéditas. La investigación, los pesos, los scripts,
  los resultados y las referencias se respaldan aparte en el directorio
  local protegido del cierre, bajo `investigacion`, fuera de Git.
- Mejora visual aprobada y pendiente. Conservar íntegramente la identidad
  violeta de Tienda-Stock. Usar una paleta multicolor diferenciada únicamente
  en el gráfico de stock por categoría. No se implementó durante el cierre.

### Reanudar en la misma PC (PowerShell 7)

Se dejan detenidos los contenedores existentes, sin eliminarlos. Abrir una
terminal en la cuenta habitual. Si Docker Desktop ya está activo, omitir
la primera línea. Arrancar solo los contenedores de este laboratorio.

```powershell
docker desktop start
Set-Location 'D:\Proyectos\Tienda-Stock-wt-02a6'
$lab = 'tienda-stock-lab-local'
$db = "supabase_db_$lab"
docker start $db
if ($LASTEXITCODE) { throw 'Revisar el contenedor de PostgreSQL. No resetear.' }
for ($i=0; $i -lt 60; $i++) {
  docker exec $db pg_isready -U postgres -d postgres -q
  if ($LASTEXITCODE -eq 0) { break }
  Start-Sleep -Seconds 2
}
if ($LASTEXITCODE) { throw 'PostgreSQL no está listo' }
$resto = 'analytics','kong','auth','rest','realtime','storage','inbucket','pg_meta','studio' | ForEach-Object { "supabase_${_}_$lab" }
docker start @resto
if ($LASTEXITCODE) { throw 'Revisar el estado del laboratorio' }
docker ps --filter "name=_$lab" --format '{{.Names}} {{.Status}}'
```

Esperar que los diez estén activos y sus comprobaciones de salud terminen.
No ejecutar reset, seed ni restaurar-datos. No iniciar otro Next si 3000
está ocupado. En la misma terminal, cargar únicamente las variables locales
que requiere Next y dejar el proceso en primer plano.

```powershell
if (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue) { throw 'Puerto ocupado' }
Set-Location 'D:\Proyectos\Tienda-Stock-wt-02a6\app'
$labVars = @{}
foreach ($linea in Get-Content -LiteralPath '.env.lab') {
  if ($linea -match '^(NEXT_PUBLIC_SUPABASE_URL|NEXT_PUBLIC_SUPABASE_ANON_KEY|SUPABASE_SERVICE_ROLE_KEY)=(.+)$') { $labVars[$Matches[1]]=$Matches[2] }
}
if ($labVars.Count -ne 3 -or $labVars.NEXT_PUBLIC_SUPABASE_URL -ne 'http://127.0.0.1:55441') { throw 'Revisar entorno local' }
foreach ($k in $labVars.Keys) { Set-Item -Path "Env:$k" -Value $labVars[$k] }
$env:LABORATORIO_VISUAL='local'
& .\node_modules\.bin\next.cmd dev --hostname 127.0.0.1 --port 3000
```

Comprobar http://127.0.0.1:3000/app/laboratorio. Solo cuando se desee
acceso móvil y siga vigente la protección de Access, abrir una segunda
terminal PowerShell 7. Obtener del panel de Cloudflare el token del túnel
`tienda-stock-laboratorio`. Introducir solo su valor en el pedido oculto,
sin pegar el comando de instalación. No guardarlo en archivos ni en Git.

```powershell
try {
  $env:TUNNEL_TOKEN = Read-Host 'Token temporal del túnel' -MaskInput
  & 'C:\Program Files (x86)\cloudflared\cloudflared.exe' tunnel run
} finally {
  Remove-Item Env:TUNNEL_TOKEN -ErrorAction SilentlyContinue
}
```

Desde el Samsung abrir la PWA o https://lab.tiendas-stock.com.ar/app/laboratorio
y completar Access con el correo autorizado y el código de un solo uso.
Al terminar, Ctrl+C en el conector y luego en Next. No instalar un servicio.

### Próxima jornada · Fase 2A.10.3 preparada, sin ejecutar

Conservar las seis referencias originales en Calibración. En Evaluación
crear REF BOXER y REF REMERA (En el catálogo, tres fotos nuevas cada una).
Crear BOXER VERDE, REMERA BEIGE, BOXER NUEVO, REMERA NUEVA, SIMILAR y
DIFERENTE (Fuera del catálogo, una toma inédita por ficha). Usar Cámara
de cada ficha. No usar «Consultar una prenda» para conservar las capturas.
Total previsto de doce nuevas, ninguna disponible al cierre.

En una tercera terminal, con el laboratorio activo, comprobar primero el
recuento. Solo tras verificar 12/12 y las etiquetas, ejecutar la segunda
orden de Python una vez. Los scripts independientes permanecen fuera de Git.

```powershell
Set-Location (Join-Path $HOME "Documents\Codex\2026-12-13\necesito-que-utilices-tu-navegador-en")
& .\work\env\Scripts\python.exe -B .\outputs\Fase-2A10-3\preparar.py
```

El comparador exige el SHA funcional exacto. Para la ejecución posterior,
usar esta copia local aislada de la base funcional. No mover la rama
comercial. Reutilizar las dependencias ya instaladas en el worktree.
Ejecutar únicamente con las doce capturas revisadas, desde el directorio
de Codex indicado arriba.

```powershell
$src = 'D:\Proyectos\Tienda-Stock-wt-02a6'
$base = Join-Path $PWD 'work\base-2A10-3'
if (Test-Path $base) { throw 'Ya existe la copia. Revisar antes de repetir.' }
git clone --no-hardlinks --no-checkout $src $base
if ($LASTEXITCODE) { throw 'No se pudo copiar la base' }
git -C $base switch --detach 70844f49da00671527af9cea52171f943ece2030
if ($LASTEXITCODE) { throw 'Revisar la base funcional' }
New-Item -ItemType Junction -Path "$base\app\node_modules" -Target "$src\app\node_modules" | Out-Null
& .\work\env\Scripts\python.exe -B -c "import sys,pathlib; sys.path.insert(0,'outputs/Fase-2A10-3'); import preparar as p; p.repo=pathlib.Path('work/base-2A10-3').resolve(); sys.argv=['preparar.py','--ejecutar']; p.main()"
```

No ajustar umbrales sobre evaluación ni integrar el modelo sin autorización.

## Fase 2B.1 — Vidriera digital — 14/12/2026

Rama `trabajo/02b1-vidriera-digital`, creada desde `5923310` sin mover las ramas
anteriores ni el motor visual 2.2.0. El laboratorio sigue en la máquina local.
Antes de la migración `0010` se guardó
`D:\Proyectos_respaldos\Tienda-Stock\2026-12-14_15-40\laboratorio.dump`.
No se tocó Cloudflare, producción, Supabase remoto ni las fotos del laboratorio.

La vidriera reutiliza `modelos.oculto`, `destacado`, `estado_publicacion` y
`reposicion_prevista`. Lo nuevo es `orden_vidriera` y la tabla `vidrieras`.
La visita anónima no recibe permisos sobre las tablas del inventario. Lee
`vidriera_catalogo`, `vidriera_archivo` y `vidriera_logo`. Las fotos salen por
`/tienda/[slug]/foto/[id]` y el logotipo por `/tienda/[slug]/logo`, con el
bucket `prendas` todavía privado.

Rutas:

- `/app/vidriera`: la prepara el dueño. Activación, nombre, slug, logotipo,
  descripción, contacto, WhatsApp, horarios, precios, cantidades, falta de
  stock, vista previa, copiar enlace, publicar, ocultar, destacar, ordenar y
  reposición.
- `/tienda/[slug]`: vidriera pública, sin cuenta. Buscador y filtros por
  categoría, talle y color.
- `/tienda/[slug]/producto/[id]`: ficha, variantes y consulta por `wa.me`.

En el laboratorio, Tienda Alfa quedó activa en `/tienda/tienda-alfa`. El buzo
gris está destacado. El WhatsApp quedó vacío para que el comercio cargue su
número con código de país. No hay reservas, descuento de stock ni ventas.

El gráfico Stock por categoría del dashboard usa la paleta por rubro pedida.
El resto de la identidad violeta no cambió.

Pruebas hechas: configuración persistente, publicar y ocultar, orden, destacado,
disponibilidad desde el inventario, fotos de ficha y miniatura, acceso sin
cookie de Tienda-Stock, aislamiento de dos comercios con reversión, ausencia de
costo, coeficiente, código y unidad física en la proyección pública, vista de
escritorio y de celular, y TypeScript sin errores.

Queda para después, sin implementar: API de WhatsApp Business, notificaciones
automáticas, plantillas de Meta y suscripciones a alertas de reposición.
Tampoco se integran Mercado Pago ni Portal Digital. No iniciar otra fase sin
autorización. La fase visual 2A.10.3 sigue preparada y sin ejecutar.

## Fase 2B.1.1 — Ajustes de la vidriera — 14/12/2026

Rama `trabajo/02b1-1-ajustes-vidriera`, creada desde `4281f75`. No se movieron
`main`, producción, Cloudflare ni el motor visual. Antes de la migración
`0011` se guardó
`D:\Proyectos_respaldos\Tienda-Stock\2026-12-14_18-25\laboratorio.dump`.

La publicación deja de ser automática. Un producto se ve en la vidriera solo si
`oculto` es falso y `estado_publicacion` es `listo`. Un ingreso nuevo sigue
naciendo en borrador y espera la decisión del dueño. La migración pasó a
`listo` los 23 borradores que ya estaban visibles, así que el laboratorio
conservó sus 24 productos publicados. El buzo gris sigue destacado.

`vidrieras.ocultar_sin_foto` es opcional y quedó en falso. Si el dueño lo
activa, el catálogo y las fotos públicas omiten los modelos sin fotografía.
El dueño puede publicar u ocultar varios productos en una sola operación y
filtrar el panel por categoría, estado y fotografía.

El menú administrativo queda fijo en el layout general: en escritorio no se
va con el contenido y, en el celular, el encabezado y el acceso al menú
permanecen visibles. La vidriera pública no usa ese menú. En el celular los
filtros públicos se agrupan detrás de un control y se pueden limpiar de una
vez. Las etiquetas de disponibilidad se leen: Disponible, Última unidad,
Agotado y Reposición prevista. Las fotos se muestran completas, sin recorte.

La ficha individual, en el celular, reserva cerca del 42 % de la altura
visible para la foto y deja nombre, precio, disponibilidad, talle y contacto
en la misma pantalla. Al tocarla, la foto se amplía y se cierra con un botón.
En escritorio la foto queda a la izquierda y los datos a la derecha. El
dashboard y su paleta no se modificaron.

Pruebas hechas: menú fijo al desplazar el panel, menú móvil abierto con el
cierre de sesión visible, ocultar y volver a publicar dos productos,
persistencia de `ocultar_sin_foto` activada y luego dejada en falso, filtros
del panel y de la vidriera, limpieza de filtros, dos columnas en 412 px,
destacado único, ficha en 412×915 y en 360×740, ampliación de la foto, ficha
de escritorio en dos columnas, aislamiento con reversión y TypeScript sin
errores. El laboratorio quedó con 24 publicados, la opción sin foto apagada
y el WhatsApp vacío.

En el laboratorio ningún producto publicado tiene más de una fotografía, así
que el deslizamiento de la galería queda escrito y sin una prueba visual con
varias imágenes. Tampoco se cargó un archivo real de logotipo en esta pasada.
Siguen sin implementar la API de WhatsApp Business, los avisos, las plantillas
de Meta y las alertas de reposición. No iniciar otra fase sin autorización.

## Fase 3 — Ventas y caja — 14/12/2026

Rama `trabajo/03-ventas-caja`, creada desde `c412aea`. No se movieron `main`,
producción, Cloudflare, el motor visual ni el trabajo de Forma. Antes de la
migración `0012` se guardó
`D:\Proyectos_respaldos\Tienda-Stock\2026-12-14_19-15\laboratorio.dump`.
Storage no se modificó.

La venta se confirma con `confirmar_venta`. En una transacción valida la
sesión de caja, los permisos, el precio guardado y los descuentos; registra
la venta, los ítems, los pagos y la auditoría; marca la unidad como vendida
e inserta el movimiento de stock. Si algo falla, no queda nada aplicado.
La misma clave de idempotencia no crea otra venta. Una unidad ya vendida no
se puede vender de nuevo. El navegador no puede insertar ventas por su cuenta.

Hay una caja activa por comercio. La sesión guarda apertura, efectivo
inicial, movimientos con motivo, arqueo y cierre. El efectivo esperado suma
el inicial, el efectivo neto de las ventas y los ingresos, y resta los
egresos. El vuelto y los pagos electrónicos no entran en ese efectivo.
Una caja cerrada no se edita. Las ventas confirmadas no se borran.

Rutas: `/app/ventas`, `/app/ventas/caja`, `/app/ventas/historial` y
`/app/ventas/[id]`. El comprobante dice que no es una factura fiscal y
prepara un ancho de 58 u 80 mm para el diálogo de impresión. El dashboard
muestra las ventas de hoy sin cambiar el gráfico ni la identidad violeta.
La vidriera sigue leyendo el estado real de las unidades.

En el laboratorio quedó abierta la caja de Tienda Alfa, con $ 10.000
iniciales y efectivo esperado de $ 10.500. La venta 000001 es la prenda
identificable Prueba de caja, código 1056, cobrada con $ 500 en efectivo
(recibidos $ 800, vuelto $ 300) y $ 1.500 por transferencia. No se publicó
en la vidriera y no reemplaza ninguna prenda de las pruebas del propietario.
Los 24 modelos publicados siguen igual.

El dueño puede descontar siempre. Un empleado solo puede hacerlo si el dueño
lo autoriza en Empleados. No hay etiquetas impresas: el código se tipea, se
recibe de un lector que actúa como teclado, o se lee con la cámara cuando el
navegador lo permite. No hay pasarela de pago, factura fiscal, devoluciones,
cola offline ni más de una caja activa por comercio.

La prueba SQL de `app/tests/ventas-caja.sql` se ejecutó y se revirtió:
venta de dos prendas, pago combinado, vuelto, descuento rechazado, aislamiento
entre comercios, venta repetida, error de cobro sin descontar stock, vidriera
agotada y arqueo en cero. TypeScript compiló sin errores. La suite
`seguridad.spec.ts` quedó alineada con la confirmación por función, pero no
se ejecutó: su restauración borra las tiendas del laboratorio.

## Fase 3.1 — Cobro del punto de venta — 14/12/2026

Rama `trabajo/03-1-optimizacion-punto-venta`, creada desde `fa3e652`.
No se movieron `main`, producción, Cloudflare, Supabase remoto, Forma ni el
motor visual. Antes de `0013` se guardó
`D:\Proyectos_respaldos\Tienda-Stock\2026-12-14_19-55\laboratorio.dump`.
El respaldo posterior a las pruebas quedó en
`D:\Proyectos_respaldos\Tienda-Stock\2026-12-14_20-10\laboratorio.dump`.
Storage y las fotografías no se tocaron.

Un medio único toma solo el total de la venta. Efectivo pide únicamente lo
recibido, ofrece importe exacto y calcula el vuelto. Si falta dinero, no
deja confirmar. El pago combinado conserva lo escrito y asigna el saldo al
segundo medio. Escribir `10000` vale diez mil pesos. El catálogo es una lista
compacta y el carrito se desplaza aparte. En el celular, productos y cobro
son dos vistas del mismo carrito. Al confirmar aparece el número, el total,
los medios y el vuelto, con nueva venta, comprobante, impresión y caja.
La impresión no se abre sola y oculta el menú.

La caja destaca el efectivo esperado. El arqueo muestra esperado, contado,
diferencia y estado antes de cerrar. El cierre definitivo pide una casilla
de confirmación. Si hay diferencia, la observación es obligatoria también en
`cerrar_caja`. No se implementaron devoluciones ni se rediseñó el dashboard.

Pruebas identificadas, sin vender prendas del propietario:

- 000002 sigue siendo la venta real: remeras 1017 y 1019, $ 31.400 en débito.
- 000003 Prueba cobro debito, $ 31.400, débito, sin tipear el total.
- 000004 Prueba cobro transferencia, $ 31.400, transferencia.
- 000005 Prueba cobro efectivo exacto, $ 100, vuelto $ 0.
- 000006 Prueba cobro vuelto, $ 31.400, recibidos $ 40.000, vuelto $ 8.600.
- 000007 Prueba cobro combinado, $ 20.000 en efectivo y $ 11.400 en débito.

Esas prendas quedaron en borrador y los 24 modelos publicados siguen igual.
El efectivo esperado del turno abierto pasó de $ 10.500 a $ 62.000:
$ 10.000 iniciales, más $ 500, $ 100, $ 31.400 y $ 20.000 de efectivo neto.
El vuelto no se sumó. Durante el arqueo en pantalla, el botón de revisar
ocupaba el lugar del cierre y un clic cerró la caja en cero. Se revirtió ese
cierre, la sesión volvió a abierta y quedó una nota `caja_reabierta`. El
botón de cierre ya no reemplaza al de revisión: hace falta marcar la
confirmación y, si hay diferencia, escribir la observación. Una prueba SQL
de faltante sin observación fue rechazada y un sobrante se revirtió; la
sesión sigue abierta.

Sigue sin etiquetas, sin prueba de la cámara en el teléfono físico, sin
pasarela, sin factura fiscal, sin devoluciones, sin cola offline y con una
sola caja activa.

## Fase 3.2 — Ajustes finales de venta y caja — 14/12/2026

Rama `trabajo/03-2-ajustes-finales-ventas`, creada desde `77ac127`.
No se movieron `main`, producción, Cloudflare, Supabase remoto, Forma ni el
motor visual. No hubo migración ni escritura en la base: no corresponde un
respaldo nuevo. El último volcado sigue siendo
`D:\Proyectos_respaldos\Tienda-Stock\2026-12-14_20-10\laboratorio.dump`.

Se quitó el texto «No hace falta volver a escribirlo». Un pago electrónico
muestra solo el medio y el importe. Los descuentos individuales y el general
siguen con las mismas validaciones del servidor, pero los selectores aparecen
solo al pedirlos. Cada descuento activo se identifica, se puede modificar o
quitar, y el ahorro y el total se recalculan. En el pago combinado quedó un
solo campo, «Importe en efectivo», que vale a la vez como aplicado y como
recibido. El segundo medio toma el saldo. «Calcular vuelto» es opcional y es
la única forma de escribir un recibido distinto. El vuelto no se muestra si
el aplicado todavía no existe y no se cuenta como ingreso de caja. El carrito
largo se desplaza por dentro; el total y confirmar quedan en el pie.

La nota `caja_reabierta` (`b40fbb0d-a309-4812-9ade-731326759d99`) no tiene
usuario a propósito. El cierre accidental de la fase 3.1, el 14/12/2026 a
las 23:04:08 UTC, dejó la sesión `ea4a3403-b860-4f4a-ab69-95b030699376` en
$ 62.000 con diferencia cero. La auditoría `caja_cerrada`
(`280c9f69-b4b3-49a6-ae6f-78e0db3f57b5`) sí identifica a Elena
(`5c5eb02e-7e04-4990-ab11-19103ed8216b`). Al reabrir, el responsable se leyó
después de anular `cerrada_por`, y por eso el usuario de la nota quedó nulo.
No se inventó un usuario ni se reescribió esa fila. Un intento anterior que
borraba la auditoría fue rechazado por el disparador y no alteró datos. La
sesión sigue abierta, las ventas 000001 a 000007 no cambiaron y
`trg_sesion_cerrada` sigue activo. No hay reapertura libre de cajas cerradas.

Pruebas hechas en la interfaz, sin confirmar una venta nueva y sin tocar el
inventario. La campera #1024 sigue en stock y la caja sigue abierta con
efectivo esperado $ 62.000 y siete ventas:

- Venta de $ 56.000, pago combinado: se escribió `10000` una sola vez y se
  eligió débito. Quedó efectivo $ 10.000, débito $ 46.000, saldo $ 0, vuelto
  $ 0 y confirmar habilitado.
- Con «Calcular vuelto» y recibido $ 20.000: vuelto $ 10.000, débito
  $ 46.000 y confirmar habilitado. Antes de escribir el recibido no apareció
  un vuelto ficticio y confirmar quedó deshabilitado.
- Efectivo como segundo medio: débito $ 10.000, efectivo $ 46.000, vuelto
  $ 0, sin un segundo importe para tipear.
- Descuento del 10 % en la prenda y otro 10 % general: total $ 45.360,
  ahorro $ 10.640, y el saldo del combinado se recalculó a $ 35.360.
- Débito único: solo «Débito» y el importe. Efectivo único con $ 50.000
  recibidos sobre $ 45.360: vuelto $ 4.640.
- Cierre con el campo vacío y la casilla marcada: el botón sigue
  deshabilitado y avisa que un campo vacío no es cero pesos. Escribir `0`
  muestra $ 0,00 y un faltante de $ 62.000 que exige observación. No se
  cerró la caja.
- En 390×844 y 844×390 no hubo desplazamiento horizontal.
- `tsc --noEmit` terminó sin errores.

Sigue sin etiquetas, sin prueba de la cámara en el teléfono físico, sin
pasarela, sin factura fiscal, sin devoluciones, sin cola offline y con una
sola caja activa.

## Fase 3.2.1 — Distribución del carrito — 14/12/2026

Misma rama `trabajo/03-2-ajustes-finales-ventas`, a partir de `89f4492`.
Solo cambió la distribución del panel de cobro. La lista de prendas ya no
tiene altura fija ni desplazamiento propio: crece con los artículos y el
subtotal, el descuento general, el total, los medios y la confirmación quedan
debajo. El panel derecho se desplaza entero. El catálogo izquierdo sigue con
su propio desplazamiento y el menú no se mueve. En el celular hay un solo
desplazamiento, el del panel de cobro.

Se revisó en pantalla, sin confirmar ventas, con una, tres y seis prendas, y
con descuentos y pago combinado activos. Cada fila muestra nombre, código,
talle, color, precio, descuento y quitar. Las prendas de prueba siguen en
stock, las ventas siguen siendo siete y la caja sigue abierta. No hubo
cambios de base ni respaldo nuevo. `tsc --noEmit` terminó sin errores.

## Cierre de jornada — 14/12/2026

El propietario probó el punto de venta en computadora y en un Samsung Galaxy
S26 Ultra. Aprueba el funcionamiento y el diseño. Queda aprobada la Fase 3,
con las correcciones 3.1, 3.2 y 3.2.1. El código aprobado es
`a3ff2e13b7fecebec0de8de8543e8f33bdf24179` en
`trabajo/03-2-ajustes-finales-ventas`. Este texto es el cierre documental de
esa rama. No se fusionó nada y `main` sigue en `141be2b`.

El laboratorio no se modificó para el cierre. Siguen las ventas 000001 a
000007, la caja abierta con efectivo inicial $ 10.000 y efectivo esperado
$ 62.000 (el vuelto no entra), 38 piezas, 18 fotografías de prenda, una
vidriera, 6 usuarios, 10 modelos y 18 fotos del laboratorio visual.
Migraciones `0001` a `0013`. No se cerró la caja.

Respaldo nuevo, sin pisar los anteriores:

`D:\Proyectos_respaldos\Tienda-Stock\2026-12-14_22-03`

Incluye el volcado de PostgreSQL, el tar de Storage, las migraciones, los
scripts de inicio y detención, la documentación, las capturas de la fase 3.1,
la configuración local y, después de este commit, el bundle de Git. Los hashes
están en `SHA256SUMS.txt` y el alcance en `MANIFIESTO.txt` de esa carpeta.
`configuracion/.env.lab` queda solo en ese respaldo privado. No se publica.

Los modelos neuronales de Forma no se copiaron de nuevo. Ya están en
`D:\Proyectos_respaldos\Tienda-Stock\Forma_2A10-7_2026-12-14_19-19-13`,
incluido `work\seg105\model.safetensors`.

La nota `caja_reabierta` sigue sin usuario. El cierre accidental de la fase
3.1 identificó a Elena en `caja_cerrada`. Al reabrir, el responsable se leyó
después de anular `cerrada_por`. No se inventó un usuario ni se reescribió
esa fila. No hay reapertura libre de cajas cerradas.

### Cómo apagar y reanudar solo Tienda-Stock

Desde `D:\Proyectos\Tienda-Stock-wt-02a6`:

```
powershell -File scripts\laboratorio\detener.ps1
```

Eso ejecuta `npx supabase stop` del proyecto `tienda-stock-lab-local` y
conserva los volúmenes. Si Next.js de esta aplicación sigue en el puerto
3000, cerrar solo ese proceso. No usar `docker compose down -v`,
`docker volume prune` ni `supabase db reset`, y no detener contenedores de
otros proyectos.

Para reanudar, con Docker Desktop en marcha:

```
powershell -File scripts\laboratorio\iniciar.ps1
powershell -File scripts\laboratorio\iniciar-app.ps1
```

Desde el 15/12/2026 la API local es http://127.0.0.1:54741. PostgreSQL escucha
en 54742, Studio en 54743, Mailpit en 54744 y analytics en 54747. La base
sombra, si se pide un diff, usa 54740. No volver a 55440–55447: Windows los
tiene reservados. La aplicación queda en http://127.0.0.1:3000 y el
laboratorio visual en http://127.0.0.1:3000/app/laboratorio. No ejecutar
`scripts\laboratorio\seed.mjs` ni `app/tests/seguridad.spec.ts` contra este
laboratorio: borran las tiendas de prueba.

### Próxima etapa, todavía no iniciada

Integración experimental del editor Forma, partiendo de esta versión
comercial aprobada. La especificación está en
`C:\Users\serme\Documents\Codex\2026-12-13\necesito-que-utilices-tu-navegador-en\outputs\Forma-2A10-7\Cursor.md`.
No se empezó.

### Pendientes

- Integración experimental de Forma.
- Etiquetas y códigos de barras.
- Prueba física del escáner móvil.
- Cambios y devoluciones.
- Reportes comerciales.
- Alertas de reposición.
- Integración con Portal Digital.
- Facturación fiscal.
- Validación general de seguridad en entorno aislado.
- Limitación histórica de la auditoría `caja_reabierta`, que no identifica
  usuario.

No iniciar otra fase sin autorización.

## Puertos del laboratorio — 15/12/2026

Al reanudar, `iniciar.ps1` no pudo publicar PostgreSQL en 55442. Windows
reserva el rango TCP 55378–55477, así que 55440–55447 quedan inutilizables
aunque ningún proceso los escuche. El fallo es el mismo en `0.0.0.0` y en
`127.0.0.1`. No se reinició la red de Docker ni se modificó el cortafuegos:
hay otros laboratorios en marcha y no se tocó Cloudflare.

Con autorización, solo `tienda-stock-lab-local` pasó a un bloque libre:

| Servicio | Puerto |
| --- | --- |
| API, Auth, REST y Storage | 54741 |
| PostgreSQL | 54742 |
| Studio | 54743 |
| Mailpit | 54744 |
| Analytics | 54747 |
| Base sombra | 54740 |

`supabase start` reutilizó los volúmenes. No hubo reset ni restauración. Tras
el cambio siguen las ventas 000001 a 000007, la caja abierta, el efectivo
inicial de $ 10.000 y el efectivo esperado de $ 62.000. También siguen 38
piezas, 18 fotografías de prenda, 36 objetos en el balde `prendas`, una
vidriera y 18 fotos del laboratorio visual. Auth, REST y Storage responden en
54741. Next.js sigue en http://127.0.0.1:3000.

La comprobación de `guard.mjs`, `iniciar-app.ps1` y Playwright solo acepta
`http://127.0.0.1:54741`. El pooler permanece apagado. Su puerto 54329 también
está reservado por Windows; no activarlo sin elegir otro. No se creó una regla
nueva de cortafuegos ni se cambió Cloudflare.

## Protocolo permanente — 15/12/2026

El propietario aprobó la recuperación del laboratorio y el cambio de puertos.
El reparto de tareas, el inicio, el cierre y los límites quedan en `AGENTS.md`.
Cursor los aplica en cada sesión mediante `.cursor/rules/protocolo-tienda-stock.mdc`.
Esos documentos no se contradicen: este archivo sigue siendo el diario.

Al dejar asentado el protocolo, la base seguía igual: ventas 000001 a 000007,
caja abierta, efectivo esperado $ 62.000, 18 fotografías de prenda, 36 objetos
en `prendas`, una vidriera y 18 fotos del laboratorio visual. Next.js del
worktree escucha en 127.0.0.1:3000 y lo sostiene el proceso de Cursor, no una
terminal manual del propietario. La integración de Forma no se inició.

## Forma experimental — 15/12/2026

El propietario autorizó la prueba de Forma dentro del ingreso de mercadería.
La rama es `experimento/03a-forma-integracion`, creada desde `e369754`. No se
tocó `main`, Portal Digital, ventas, caja, el dashboard ni la vidriera visual.

Antes de la migración se guardó
`D:\Proyectos_respaldos\Tienda-Stock\2026-12-15_13-45-forma`. El volcado se
listó con `pg_restore -l` y no se restauró sobre la base viva. Los pesos de
BiRefNet Lite siguen en
`D:\Proyectos_respaldos\Tienda-Stock\Forma_2A10-7_2026-12-14_19-19-13`.

La migración `0014_forma_experimental.sql` agrega `fotografias.publicar`
(las fotos históricas quedan publicables), el balde privado `forma-privado` y
las tablas de activos, revisiones, trabajos y comprobantes. La vidriera filtra
las fotos no autorizadas tanto en el catálogo como al resolver cada archivo.

Forma se enciende con `FORMA_EXPERIMENTAL=1` y solo para Tienda Alfa. Esas
variables viven en `app/.env.lab`, que no se versiona. El procesador Python
escucha en `127.0.0.1:18766`, exige un secreto y mantiene el modelo cargado.
Atiende una inferencia por vez, con una espera de hasta seis pedidos. No tiene
apagado remoto ni publica archivos.

En el ingreso, después de elegir una foto, se ofrece «Usar original» o
«Editar fotografía». El editor reutiliza el recorte, la corrección manual, el
pincel, deshacer y rehacer, el zoom, la rotación, el centrado, los márgenes,
los tres fondos, la comparación y el restablecimiento. «Aplicar cambios»
devuelve la foto al formulario sin borrar los datos ya escritos. «Cancelar»
vuelve a la foto original. El guardado sigue siendo el ingreso normal. Una
foto editada no se publica en la vidriera salvo que el propietario marque la
autorización.

Para iniciar: `scripts\laboratorio\iniciar.ps1`, después
`scripts\laboratorio\iniciar-forma.ps1` y
`scripts\laboratorio\iniciar-app.ps1`. Para apagar solo el procesador,
`scripts\laboratorio\detener-forma.ps1`. Para apagar el laboratorio, detener
Next.js de este worktree y ejecutar `detener.ps1`. Con
`FORMA_EXPERIMENTAL=0` y Next.js reiniciado, el ingreso tradicional sigue
igual.

Pruebas del 15/12: el ingreso tradicional guardó la pieza 1063 con foto
publicable y sin revisión de Forma. La edición guardó la pieza 1062, conservó
el original, asoció la revisión y dejó la foto fuera de la vidriera. Cancelar
el editor no borró los datos del formulario. La pieza 1062 se ve en el
inventario. Alfa no lee filas de Forma de Beta. Dos inferencias cálidas
tardaron 7,9 s y 7,2 s. El proceso del modelo usa unos 2333 MiB de trabajo y
3360 MiB privados. TypeScript compiló sin errores. Siguen las ventas 000001 a
000007 y la caja abierta con $ 10.000 iniciales. No se inició otra fase.

Quedaron en el inventario de prueba las piezas 1062 y 1063. No forman parte
del stock histórico.

## Fase 3A.2 — Lienzo, máscara e ingreso — 15/12/2026

La prueba física con las remeras Energy Line y Taverniti guardó bien, pero el
zoom tapaba la prenda, la corrección manual tenía que ser más precisa y, al
guardar, el formulario conservaba el modelo, el talle, el color y el precio.

El control de zoom salió del lienzo y quedó junto al título Corrección. Al
abrir, la fotografía entra completa y ningún control cubre sus bordes. El zoom
solo cambia la vista: al volver a 100 % el encuadre se recentra y el archivo
guardado no depende de ese desplazamiento.

Borrar y Recuperar usan la misma máscara y las coordenadas de la imagen, también
después de girar o ampliar. El trazo acepta mouse, dedo y lápiz, se ve el
tamaño del pincel y la página no se desplaza mientras se pinta. Deshacer y
rehacer siguen cada corrección. El contorno se actualiza con la máscara. Los
huecos de un píxel, rodeados por la prenda, dejan ver la tela original; no se
inventa textura ni se cambió BiRefNet. Los restos grandes, como otra prenda o
una percha, se quitan con Borrar.

La vista del editor usa la misma imagen sRGB que compone el servidor. La
miniatura del formulario y la ficha guardada salen de esa composición, hasta
1400 px y calidad 82. El original privado se conserva. El zoom no entra en el
archivo.

«Aplicar cambios» sigue conservando los datos del formulario. «Guardar y cargar
otra», cuando el guardado sale bien, limpia foto, modelo, talle, color,
cantidad, costo, precio, notas y la autorización de vidriera, y muestra el
código con el enlace a la ficha. Si el guardado falla, no borra lo escrito.
Se quitó el texto de reconocimiento visual. Las categorías que solo se diferencian
por mayúsculas se muestran una vez; los registros no se fusionaron. El indicador
de desarrollo de Next.js no se muestra en la pantalla.

Pruebas del 15/12 por la tarde: recorte automático, borrado, recuperación,
deshacer, rehacer, zoom y giro con la coordenada dentro de la foto. Se
simularon eventos de mouse, dedo y lápiz; la prueba física del S Pen queda para
el propietario. «Aplicar cambios» conservó el formulario. El guardado creó la
pieza 1068, privada, de 900 × 1200, con revisión y original. Un segundo ingreso
creó la 1069 sin arrastrar datos. 1068 no está en la vidriera. TypeScript
compiló sin errores. Siguen siete ventas y la caja abierta con $ 10.000.
No se modificó BiRefNet ni se inició otra fase. Las piezas 1068 y 1069 quedan
en el inventario de prueba.

## Credenciales de prueba — 15/12/2026

La dueña de Tienda Alfa entra con `elena.alfa@tienda-stock.test`. La
contraseña se lee en `app/.env.lab`, clave `LAB_PASSWORD`. El archivo está
ignorado por Git. No se modificó la contraseña, no se ejecutó el seed y no se
alteró ninguna cuenta. `scripts/laboratorio/seed.mjs` usa esa misma clave y
sigue prohibido en este laboratorio.

## Protocolo — credenciales, puertos y seed — 15/12/2026

Se aprobó el commit documental `1c5cd7f`. No contiene contraseñas, tokens ni
claves: solo indica que la cuenta de prueba se consulta en `app/.env.lab`.
El protocolo permanente ahora también exige comprobar el firewall antes de
habilitar el túnel cuando cambian los puertos, y prohíbe ejecutar scripts de
seed sobre el laboratorio existente. No se modificó ninguna funcionalidad.

## Fase 3A.1 — Corrección de Forma — 15/12/2026

La prueba física en el Samsung rechazaba «Aplicar cambios» con «La edición no
corresponde a esta fotografía». La foto de la cámara queda guardada en
horizontal, 4000 × 3000, con orientación EXIF 6. El celular la muestra en
vertical y calcula 2291 × 3055. Sharp, en cambio, informaba 4000 × 3000
después de `rotate()` aunque los píxeles reales ya eran 3000 × 4000. El
servidor armaba 3055 × 2291 y rechazaba la edición. Las fotos de escritorio
sin EXIF coincidían, por eso antes parecía funcionar.

`orientar()` ahora usa el tamaño visible, el que ya aplica el navegador. La
igualdad de dimensiones sigue siendo obligatoria: una revisión de 3055 × 2291
sobre esa foto vertical se rechaza. Una máscara vacía también. Una fotografía
de otro comercio responde «La fotografía no pertenece a este comercio».

Había un segundo fallo que esa prueba no alcanzaba a mostrar. Sharp valida el
recorte antes de ampliar el lienzo. Con margen y centrado, «Aplicar cambios»
podía fallar aunque las medidas coincidieran. La ampliación ahora se
materializa y después se recorta. No se aflojó ninguna validación.

El aviso blanco de la esquina era un cartel vacío, sin texto. Se eliminó. El
desplazamiento del lienzo solo ocurre con zoom mayor a 1 y no deja salir la
foto. Al volver a 100 %, o al girar el celular, el encuadre se recentra. La
máscara, el historial, los márgenes y el centrado se conservan. Girar no vuelve
a segmentar. Recuperar y Borrar no mueven el lienzo.

En vertical el lienzo queda arriba y las herramientas abajo, sin tapar el
título. En horizontal el lienzo queda a la izquierda y un panel compacto a la
derecha. «Aplicar cambios» se destaca en violeta cuando está habilitado. Los
mensajes son «Eliminando fondo…» y «Aplicando cambios…».

Se probó en la interfaz con una foto de 4000 × 3000 y orientación 6, que el
editor midió como 2291 × 3055. Se eliminó el fondo, se subió el margen a 18 %,
se centró y se pintó una corrección. Al girar se conservaron la máscara, el
historial, el margen y el centrado. «Aplicar cambios» volvió al formulario con
el nombre, la categoría, la marca, la descripción, el talle M, el color azul,
el costo y la nota intactos. El guardado creó la pieza 1064: foto editada de
1400 × 1400, privada, revisión asociada y original de 4000 × 3000 conservado.
No aparece en la vidriera. Se revisó 360 × 740, 412 × 915, 740 × 360, 915 × 412
y escritorio a 1280 × 800. TypeScript compiló sin errores. Siguen las ventas
000001 a 000007 y la caja abierta con $ 10.000 iniciales. No se modificó
BiRefNet ni se inició otra fase. La pieza 1064 queda en el inventario de
prueba, junto con 1062 y 1063.

## Fase 3A.3 — Usabilidad de Forma — 15/12/2026

La prueba física de la pieza 1070 confirmó la edición, la ficha y el inventario.
Quedaron cuatro ajustes. El deshacer solo retrocedía una vez porque el historial
guardaba la máscara y, debajo de la selección automática, todavía estaba la foto
sin recortar. Un segundo retroceso salía de esa selección. La barra, además,
se desplazaba de costado y se llevaba el toque. No había repetición al mantener
el botón. El contorno se encendía solo al terminar el recorte. En el inventario
seguían las dos grafías de Remera, y la ficha hablaba de una vidriera que ya
existe.

La barra quedó en dos filas: Deshacer y Rehacer, y después Resultado, Comparar,
Original y Contorno. Entran sin desplazamiento en vertical, horizontal y
escritorio. El zoom sigue junto al título Corrección, fuera de la fotografía.

El contorno nace apagado y solo aparece si se lo pide. Se dibuja encima de la
vista. No entra en la máscara ni en el archivo guardado.

Cada pincelada, giro, margen, centrado o fondo es un paso. Deshacer y Rehacer
avanzan de a uno. Mantenerlos repite la acción y se detiene al soltar, al
cancelar el gesto o al llegar al extremo. Una edición nueva borra solo lo que
estaba por rehacerse. El zoom y el giro del celular no consumen pasos. La
máscara se guarda comprimida y los pasos que no la cambian reutilizan esos
datos: no se copia la fotografía. Al retroceder todo se vuelve a la máscara
automática. El fondo Original sigue mostrando la fotografía sin segmentación.
Restablecer selección vuelve a esa máscara y también puede deshacerse.

En el inventario, «remera» y «Remera» son un solo filtro y sus prendas aparecen
juntas. Los registros no se fusionaron. La ficha dice «Lista para la vidriera»
y explica que se publica si está lista y no está oculta, que cada fotografía
conserva su autorización y que no se envían avisos.

Se recorrieron diez pasos, diez hacia atrás y diez hacia adelante, con la imagen
idéntica al punto de partida y al punto editado. Una edición posterior dejó el
rehacer vacío. Mantener Deshacer consumió cuatro pasos y se detuvo al soltar.
El contorno cambió la vista y no el archivo. Se simularon mouse, dedo y lápiz.
El zoom sobrevivió al deshacer. Se revisó escritorio, 412 × 915 y 915 × 412.
El filtro único mostró piezas de las dos grafías, entre ellas la 1000 y la 1057.
TypeScript compiló sin errores. No se modificó BiRefNet ni se inició otra fase.
No se crearon prendas nuevas. La prueba física de mantener Deshacer en el
Samsung queda para el propietario.

## Fase 3A.4 — Forma horizontal y regreso de la vidriera — 15/12/2026

El propietario confirmó en el celular la edición, el guardado, la limpieza del
formulario y la prenda en el inventario. La presentación vertical quedó como
estaba. Esta fase solo ajusta el editor cuando el celular está acostado, el
aprovechamiento de la PWA y dos recorridos de la vidriera.

En horizontal, Deshacer y Rehacer pasan al encabezado, en el espacio que había
entre Forma y Cancelar / Aplicar cambios. La fila de herramientas queda en
Resultado, Comparar, Original y Contorno. Las medidas en píxeles salen del
encabezado principal y siguen en el documento para el motor; en vertical se
ven igual que antes. El margen de la vista baja de 16 a 6 píxeles solo en esa
orientación, así la fotografía gana altura. El recorte, el zoom y el archivo
guardado no cambian. El panel lateral sigue a la derecha. En 915 × 412 el
encabezado mide 36 píxeles, los dos botones quedan entre la marca y las
acciones, la barra no se desplaza de costado y el lienzo pasó de 296 a 338
píxeles de alto. En 412 × 915 se conservan las dos filas, la medida visible y
el lienzo de 412 × 509.

La barra negra con el nombre y el dominio es la barra de Chrome, no un
encabezado de la aplicación. El manifiesto ya pedía `standalone`, con
`start_url` y `scope` en `/`. El color de tema era casi negro (`#182322`) y
pintaba esa barra. Vista previa abría otra ventana: desde la PWA instalada eso
es una pestaña de Chrome, y Atrás cierra esa actividad y puede salir de la
aplicación. Además, el service worker solo se registraba en producción, así que
el laboratorio en desarrollo no cumplía el criterio de instalación y el acceso
directo quedaba como pestaña. El color de tema pasó a `#F6F4FB`, el service
worker se registra también en desarrollo y no guarda `/_next` ni las rutas
privadas. La redirección de autenticación no se tocó. No se fuerza pantalla
completa ni se ocultan los controles del sistema. Para ver el modo independiente
hay que abrir la aplicación instalada; si se agregó al inicio antes de este
cambio, conviene volver a abrirla o reinstalarla. Una pestaña normal de Chrome
sigue mostrando su barra, ahora clara.

Vista previa de la administración abre la vidriera en la misma ventana. Antes
de salir se guarda el formulario en la sesión. En la vidriera y en la ficha
aparece «Volver a administración» y vuelve a `/app/vidriera` con los textos sin
guardar. Una visita pública no tiene esa marca y no muestra el control. El
archivo del logotipo no se puede recuperar: el navegador no conserva el archivo
elegido y todavía no enviado.

Guardar vidriera ya persistía. El aviso estaba arriba del formulario largo y
no se veía. Ahora el botón dice «Guardando…» mientras espera, después «Cambios
guardados correctamente», y el error queda junto al botón. El botón no acepta
otro envío mientras guarda. Si falla, el formulario sigue como estaba. Se
guardó un horario de prueba, se vio en la base y al recargar, y se restituyó
«Lunes a sábado de 10 a 19». Un enlace de dos letras mostró el error, conservó
lo escrito y no cambió el enlace público. Se abrió la vista previa, una ficha,
la vidriera y la administración, en escritorio y en 412 × 915. La visita
pública no mostró administración. Los botones del formulario se apilan a lo
ancho y el regreso administrativo cabe sin desborde.

No se modificó BiRefNet, el historial de edición, el borrado, el guardado de
fotografías, el ingreso, el inventario, las ventas, la caja, las reglas de
publicación, la base de datos, Cloudflare ni el túnel. TypeScript compiló sin
errores. No se inició otra fase.

## Fase 3A.5 — Foto de la unidad y modo de la PWA — 15/12/2026

Las unidades 1071 a 1080 son la misma variante: remera estampada, verde, XL,
a $ 30.000. El ingreso guarda una sola fotografía y la ata a la primera unidad
del lote, la 1071. El modelo comercial también tiene otras variantes. Su foto
principal pertenece a la 1036, negra, talle S, y es la única de ese modelo
autorizada para la vidriera.

El inventario agrupa por variante y muestra la unidad más antigua, que es la
que tiene la foto verde. El dashboard, la ficha, el buscador y el punto de
venta pedían la foto de cada unidad y, si no la encontraban, usaban la
principal del modelo. Por eso 1072 a 1080 mostraban la remera negra. No había
fotos cruzadas en la base: la consulta elegía mal.

Ahora una unidad usa su propia foto. Si no tiene, usa la foto compartida por
las unidades idénticas de su variante. No hereda la de otro color ni la de
otro talle. Si la variante no tiene foto, queda el marcador vacío. No se
reasignaron registros ni se cambió `publicar`. La 1037, negra S, sigue viendo
la foto de la 1036. La 1066 conserva su foto verde L. La 1000, sin foto de
variante, sigue sin imagen. En la vidriera pública la remera estampada muestra
solo la foto autorizada, la negra, también al elegir XL verde. La foto verde
XL no está autorizada y no se publica.

El recuadro Ventas no estaba vacío por un error. `indicadores_ventas` cuenta
las confirmadas del día del comercio. Las siete ventas del laboratorio son del
14 de diciembre. El 15 no hay ninguna. El título pasó a «Ventas de hoy» y el
vacío dice «Sin ventas hoy», con el enlace a la caja. Las ventas y la caja no
se modificaron. El historial sigue mostrando 000001 a 000007.

La barra con «Tienda-Stock» y `lab.tiendas-stock.com.ar` es la barra de Chrome.
Aparece cuando el icono del inicio es un acceso directo, no una aplicación
instalada. Cambiar el color solo la pinta. El manifiesto ya pide `display:
standalone`, con inicio y alcance en `/`. Se le agregó el identificador `/`
para que una reinstalación sea la misma aplicación. El service worker ahora
puede activarse aunque falle una página pública del precaché, y en esta
comprobación quedó `activated`. Una pestaña normal sigue en modo navegador:
desde la página no se puede ocultar la barra de dirección.

Chrome solo esconde esa barra si el sitio se abre desde la aplicación
instalada. El icono creado antes de que el service worker se registrara no se
convierte solo. Hay que reinstalarlo, con la sesión de Access ya aceptada:

1. En Chrome del Samsung, abrir `https://lab.tiendas-stock.com.ar`.
2. Completar Cloudflare Access. No se debilita ni se evita.
3. Recargar una vez y esperar a que el service worker quede activo.
4. Quitar el icono anterior de la pantalla de inicio.
5. En el menú de Chrome elegir «Instalar aplicación». Si solo ofrece «Agregar
   a la pantalla de inicio» o «Crear acceso directo», la instalación no cumple
   los criterios y ese icono volverá a mostrar la barra.
6. Abrir el icono nuevo. La barra permanente no debe aparecer.

Access sigue delante del dominio. Si la sesión venció, el ingreso de Access
está en otro sitio y Chrome puede mostrar una barra mientras dura ese paso.
Al volver a `lab.tiendas-stock.com.ar`, la aplicación instalada recupera el
modo independiente. La redirección de autenticación de Tienda-Stock permanece
dentro del alcance y no es la causa de la barra. No se tocó Cloudflare, el
túnel, el firewall ni Forma.

Se revisó escritorio y 412 × 915. TypeScript compiló sin errores. No se inició
otra fase.

## Cierre de jornada — 15/12/2026

El propietario aprueba la integración funcional de Forma. En el Samsung
Galaxy S26 Ultra confirmó la PWA instalada, en vertical y en horizontal. La
rama es `experimento/03a-forma-integracion`. El código de esta jornada queda
en el commit documental de este cierre. No se fusionó nada y `main` sigue en
`141be2b`. No se borraron ramas.

Forma quedó usable dentro del ingreso: edición, guardado, limpieza del
formulario y prenda visible en el inventario. En horizontal, Deshacer y
Rehacer están en el encabezado y la fotografía aprovecha la altura. La
presentación vertical se conservó. Cada unidad muestra su fotografía o la
compartida por las unidades idénticas de su variante. Las 1071 a 1080, verde
XL, ya no toman la foto negra de la 1036. La vidriera administrativa abre la
vista previa en la misma ventana y vuelve con «Volver a administración».
Guardar vidriera muestra «Guardando…» y «Cambios guardados correctamente».
Las siete ventas siguen siendo las del 14 de diciembre. El dashboard las
presenta como ventas de hoy y, este día, dice «Sin ventas hoy».

La PWA instalada desde Chrome quedó en modo independiente. El icono anterior,
que era un acceso directo, mostraba el nombre y el dominio. La reinstalación
como aplicación los retiró. Cloudflare Access y el túnel no se modificaron.

### Laboratorio al cierre

Migraciones `0001` a `0014`, aplicadas. No hay migraciones pendientes en el
repositorio. Siguen 7 ventas, 57 piezas, 28 fotografías de prenda, 1 vidriera,
16 activos de Forma, 9 revisiones, 32 trabajos y 8 comprobantes. La caja sigue
abierta, con efectivo inicial $ 10.000. No se cerró ni se reescribió.

| Servicio | Puerto |
| --- | --- |
| API, Auth, REST y Storage | 54741 |
| PostgreSQL | 54742 |
| Studio | 54743 |
| Mailpit | 54744 |
| Analytics | 54747 |
| Base sombra | 54740 |
| Next.js | 3000, solo en 127.0.0.1 |
| Procesador de Forma | 18766, solo en 127.0.0.1 |

Respaldo nuevo, sin pisar los anteriores:

`D:\Proyectos_respaldos\Tienda-Stock\2026-12-15_20-29`

Incluye el bundle de todas las ramas, el volcado de PostgreSQL, el tar de
Storage, las migraciones, la documentación y la configuración local. Los
hashes están en `SHA256SUMS.txt`. `configuracion/.env.lab` queda solo en ese
respaldo privado. No se publica. Los pesos de BiRefNet Lite no se copiaron de
nuevo. Siguen en
`D:\Proyectos_respaldos\Tienda-Stock\Forma_2A10-7_2026-12-14_19-19-13`,
incluido `work\seg105\model.safetensors`. El volcado anterior a Forma sigue en
`D:\Proyectos_respaldos\Tienda-Stock\2026-12-15_13-45-forma`.

### Cómo apagar y reanudar solo Tienda-Stock

Codex apaga el túnel primero. Después, desde
`D:\Proyectos\Tienda-Stock-wt-02a6`:

```
powershell -File scripts\laboratorio\detener-forma.ps1
powershell -File scripts\laboratorio\detener.ps1
```

`detener.ps1` ejecuta `npx supabase stop` del proyecto
`tienda-stock-lab-local` y conserva los volúmenes. Si Next.js de esta
aplicación sigue en el puerto 3000, cerrar solo ese proceso. No usar
`docker compose down -v`, `docker volume prune` ni `supabase db reset`, y no
detener contenedores de otros proyectos.

Para reanudar, con Docker Desktop en marcha:

```
powershell -File scripts\laboratorio\iniciar.ps1
powershell -File scripts\laboratorio\iniciar-app.ps1
powershell -File scripts\laboratorio\iniciar-forma.ps1
```

La API local es http://127.0.0.1:54741. La aplicación queda en
http://127.0.0.1:3000 y Forma en http://127.0.0.1:18766/estado. El acceso
móvil lo vuelve a abrir Codex, con Cloudflare Access. No ejecutar
`scripts\laboratorio\seed.mjs` ni `app/tests/seguridad.spec.ts` contra este
laboratorio: borran las tiendas de prueba.

### Próxima etapa, preparada el 15/12 y hecha el 17/12

Etiquetas comerciales, impresión individual y por lote, códigos de barras,
lectores físicos y lectura con la cámara del celular. El 15 de diciembre
quedó solo anotada. Se implementó el 17 de diciembre como Fase 4.1. El
reconocimiento visual neuronal, con los fondos ya eliminados, queda para
Codex en su entorno independiente.

## Reanudación — 17/12/2026

Se retomó el worktree `D:\Proyectos\Tienda-Stock-wt-02a6` en el commit
`5025e7c`, con los volúmenes de Supabase intactos. La API, Next.js y Forma
volvieron a responder. Siguieron 7 ventas, 57 piezas, 28 fotografías, 1
vidriera, 16 activos de Forma, 9 revisiones, 32 trabajos y 8 comprobantes.
La caja seguía abierta. No se ejecutó semilla ni se borró ningún volumen.

## Fase 4.1 — Etiquetas y códigos de barras — 17/12/2026

Rama `trabajo/04-1-etiquetas-codigos-barras`, creada desde `5025e7c`. No se
fusionó con `main` y no se tocó Forma, Cloudflare ni Portal Digital. No hubo
migración: el código de barras se calcula desde `piezas.codigo` y el diseño
de la etiqueta queda en el navegador.

La sección nueva es `/app/etiquetas`. Cada unidad conserva su código. Las
1071 a 1080 siguen siendo la remera estampada verde XL, a $ 30.000, y cada
una tiene un Code 128 distinto. Un decodificador local leyó esos diez
códigos. La impresión individual y la múltiple salen por el diálogo del
navegador, con la página en milímetros, y no cambian el stock. En inventario,
el 1071 abre su ficha. En ventas, entra al carrito con foto, talle, color y
precio; repetirlo avisa que ya está. Una unidad vendida o un código de otro
comercio no se agregan. Confirmar la venta sigue siendo el único descuento.

### Rutas y piezas

- `/app/etiquetas`: filtros, selección, lote, vista previa e impresión.
- `app/lib/etiquetas/code128.ts`: Code 128, juego B, y su decodificador.
- `app/lib/etiquetas/consulta.ts`: estado de un código dentro del comercio.
- `app/components/lector-codigo.tsx`: teclado, cámara y escritura manual.
- `app/components/codigo-barras.tsx`: dibujo SVG.
- Inventario y ventas usan el mismo lector.

### Pruebas

Automatizadas, sin impresora ni lector físico: los códigos 1071 a 1080 se
codifican y ZXing los lee; `tsc --noEmit` compila; la pantalla muestra diez
etiquetas distintas de 50 × 30 mm, verde XL; el medio de impresión oculta el
menú; el celular vertical y el horizontal no desbordan. En el navegador se
abrió la ficha exacta de la 1071, la venta rechazó el duplicado, la 1017
vendida y el código 9999, y el carrito se canceló. Siguen 7 ventas y la 1071
en stock.

Queda para el propietario, con impresora o lector real: guardar el PDF desde
el diálogo del navegador, imprimir en la térmica y leer una etiqueta con el
escáner USB o con la cámara del Samsung. Esta sesión no pudo generar el
archivo PDF porque el navegador de revisión bloquea esa orden, y el
Chromium de Playwright no está instalado en esta máquina.

## Fase 4.2 — Etiquetas, orden y fotos del carrito — 17/12/2026

Rama `trabajo/04-2-etiquetas-ventas`, creada desde `76d0283`. No se fusionó
con `main`. No hubo migración. No se tocó Forma, el algoritmo Code 128, los
precios, el stock, los códigos, la caja, Supabase, Cloudflare ni el
reconocimiento visual. Codex sigue con el catálogo maestro de indumentaria;
esta fase no integra modelos neuronales.

### Pantalla de etiquetas

En escritorio y en el celular horizontal, la búsqueda y la selección quedan
a la izquierda y el formato, la vista previa y la impresión a la derecha,
cerca de 65/35. La vista previa permanece visible al recorrer el listado.
Los filtros de categoría, talle, color, lote y fechas están en «Más filtros».
En el celular vertical la pantalla se apila y los controles siguen cómodos
para el dedo. El listado ya no vive en un recuadro bajo: se recorre con la
página. La etiqueta de 50 × 30 mm sigue midiendo 189 × 113 px en pantalla y
la impresión sigue en milímetros. Imprimir no cambia el stock.

La tienda funciona sin impresora, sin etiquetas físicas y sin lector. El
código interno sigue identificando cada unidad, y imprimirlo es opcional.
Después de un ingreso exitoso, el botón habitual sigue siendo «Guardar y
cargar otra». Al lado aparece «Imprimir etiquetas», que abre esas unidades
ya creadas. No genera otro ingreso, no duplica registros y no descuenta
stock. Los formatos chicos, 50 × 30, 60 × 40 y 40 × 60 mm, siguen disponibles.
No se asume una impresora Bluetooth ni se agregó un controlador.

### Orden

Etiquetas, Stock y Ventas comparten el mismo orden. El predeterminado es
nombre A-Z, con las reglas del español de Argentina y sin distinguir
mayúsculas. Si dos nombres empatan, decide el código individual, de menor a
mayor. El orden se aplica antes de paginar y no borra la búsqueda, los
filtros ni la selección.

### Inventario

La ruta del inventario es `/app/stock`. El menú, el tablero, la ficha, el
ingreso y el lector ya apuntaban ahí. `/app/inventario` ahora redirige a
`/app/stock` y no duplica la pantalla.

La leyenda de antigüedad dice que cuenta los días desde el ingreso y que no
calcula las ventas. El cálculo y el historial no cambiaron.

### Fotos del carrito

El catálogo mostraba la foto y el carrito pedía de nuevo la dirección
firmada. Esa dirección vence a los 30 minutos: la imagen ya vista seguía en
pantalla y la nueva del carrito quedaba rota. Ahora el catálogo y el carrito
piden la miniatura por la aplicación, con la sesión del comercio, y usan la
foto de la unidad o, si no tiene, la de su misma variante. Si no hay una
imagen válida, se muestra «Sin foto». No se reasignaron fotografías ni se
modificó Storage. La 1036, la 1038 y las verdes XL 1071 a 1080 cargan en el
carrito la misma foto que en el catálogo. Las 1071 a 1080 comparten la de su
variante.

### Propuesta: código del fabricante

Todavía no se implementa. Queda para la decisión del propietario.

El código interno de cada unidad sigue siendo `piezas.codigo`. El código del
fabricante o del proveedor sería otro dato, opcional, guardado en la
variante y no en la unidad. Un mismo código de fabricante puede corresponder
a varias unidades físicas de esa variante, por ejemplo todas las remeras
verdes XL de un mismo artículo.

Validación propuesta: recortar espacios, rechazar un texto vacío guardándolo
como nulo, limitar el largo y no tratarlo como un Code 128 interno. Dos
comercios pueden repetir el mismo texto. Dentro de un comercio, el par
comercio y código de fabricante sería único cuando el dato existe.

Si alguien busca un número, primero se resuelve el código interno. Si no hay
unidad con ese código y sí hay una variante con ese código de fabricante, no
se elige una unidad sola: se muestran las disponibles de esa variante para
que la persona elija. Si al guardar un código de fabricante coincide con el
código interno de alguna unidad del mismo comercio, gana la unidad y el
guardado avisa la ambigüedad. No se crea la columna hasta que el propietario
apruebe esta propuesta.

### Pruebas

`tsc --noEmit` compiló. En el navegador, a 1280 × 900 y zoom 100 %, la
vista previa, el formato y la impresión se ven juntos; la proporción medida
fue 612 px y 330 px. Una etiqueta y la selección llegada desde el ingreso
muestran la unidad exacta. El orden A-Z arranca en Blaizer. En ventas, el
filtro verde con código ascendente conserva el carrito. En stock, el filtro
de remera y el cambio a precio menor a mayor vuelven a la página 1 sin
perder el filtro. `/app/inventario` abre `/app/stock`.

En ventas se agregaron la 1036 y la 1038 con un toque y la 1071 con el
código. Las tres fotos del carrito cargaron y coinciden con el catálogo.
Se quitó la 1038 y se canceló el carrito. No se confirmó ninguna venta.
Siguen 7 ventas, 57 piezas y la 1071 en stock. El celular vertical, 412 ×
915, apila la pantalla sin desborde. El horizontal, 915 × 412, mantiene las
dos columnas y la vista previa visible. No se creó un ingreso nuevo, para
no alterar el stock: el enlace de impresión se comprobó con las unidades
1071 y 1072 ya existentes.

Queda para el propietario la impresión física y la decisión sobre el código
del fabricante.

### Pendientes de fases anteriores

- Confirmación física, en el Samsung, de mantener presionado Deshacer para
  repetir el paso. La integración de Forma está aprobada; ese gesto quedó
  sin una comprobación explícita del propietario.
- En la vidriera pública, no mostrar la fotografía de un color distinto al
  de la variante elegida. Hoy la ficha pública de la remera estampada muestra
  la única foto autorizada, la negra, también al elegir XL verde. La foto
  verde no está autorizada y no debe publicarse para resolverlo.
- Reconocimiento visual neuronal con fondos eliminados. Lo investiga Codex
  en un catálogo maestro independiente. No se integra en el ingreso ni en
  las ventas.
- Impresión física y lectura con el escáner o la cámara del Samsung. La
  pantalla ya está lista y la tienda funciona sin usarlas.
- Decisión del propietario sobre el código opcional del fabricante. La
  propuesta está arriba y no tiene migración.
- Cambios, devoluciones y reportes.
- Alertas de reposición.
- Integración con Portal Digital.
- Facturación fiscal.
- Validación general de seguridad en entorno aislado.
- Limitación histórica de la auditoría `caja_reabierta`, que no identifica
  usuario.

## Fase 4.3 — Etiquetas, inventario y cobro — 17/12/2026

Rama `trabajo/04-3-experiencia-comercial`, creada desde `e077143`. No se
fusionó con `main`. No hubo migración. No se tocaron las fotografías de
Storage, los precios, los códigos, las ventas históricas, la caja, Forma,
Cloudflare ni el algoritmo Code 128. Imprimir sigue siendo opcional y no
cambia el stock. Confirmar la venta sigue siendo el único descuento.

### Causas

Una etiqueta térmica de 50 × 30 mm ocupaba tres hojas porque el marco de la
aplicación mide una pantalla completa y el listado dejaba un margen de 12 px
antes de la etiqueta. El navegador partía esa altura en páginas del tamaño
de la etiqueta. Además, la última hoja pedía un salto de página. En Tienda
Alfa el botón Logotipo no mostraba nada: el comercio no tiene logotipo
guardado. En ventas, cada unidad física era una tarjeta, aunque 1028 y 1029
son la misma camisa y las 1071 a 1080 son la misma remera. En el celular
horizontal, el encabezado y los filtros dejaban el catálogo sin altura
útil. La tabla de inventario se desplazaba de más y recortaba las fotos.

### Etiquetas

Cada tarjeta muestra la miniatura de la unidad o, si no tiene, la de su
misma variante, entre la casilla y la descripción. Si no hay foto, dice
«Sin foto». Las fechas del listado y de los lotes son DD/MM/AAAA. El listado
carga de a 40. «Elegir esta página (N)» marca solo esa página y la selección
se conserva al cambiar de página. En el celular, una barra fija muestra
cuántas hay elegidas, «Ver etiquetas» e «Imprimir», con margen para el borde
inferior de Android. Abrir la vista previa no borra la selección, los
filtros ni el lugar del listado.

En escritorio la vista previa puede crecer hasta 2,4 veces. La etiqueta
impresa no cambia: 50 × 30 mm siguen siendo 50 × 30 mm. El logotipo de
laboratorio, una percha y una prenda en un solo color, se usa solo para
Tienda Alfa cuando el laboratorio local está activo y el comercio no tiene
un logotipo propio. Queda arriba del precio, a la derecha. No reemplaza el
logotipo de otro comercio.

La impresión térmica pone una etiqueta por hoja, en los milímetros elegidos.
La hoja A4 reparte varias y dice cuántas entran: con 50 × 30 mm, margen de
hoja 8 mm y separación 2 mm, entran 24. Diez etiquetas ocupan una sola hoja
A4 y conservan diez códigos distintos. El navegador no permite apagar desde
la página sus encabezados y pies; el texto de la pantalla pide desactivarlos
en el diálogo de impresión.

Queda anotado, sin implementar: hoja Oficio con medidas configurables, una
cola persistente de etiquetas pendientes y el aprovechamiento de una hoja
autoadhesiva ya empezada.

### Inventario

Sigue la vista de fotos y el orden alfabético. En el Samsung horizontal la
tabla entra en el ancho, con las fotos completas y sin recortarlas mediante
`overflow: hidden`. En el vertical angosto la tabla se puede desplazar. Las
fechas de la tabla, la ficha y los movimientos son DD/MM/AAAA. Cada unidad
muestra los días reales desde el ingreso, calculados con la zona del
comercio: «0 días», «2 días», «17 días». Los colores siguen los mismos
umbrales, 15 días y 30 días. Si un grupo tiene ingresos distintos, se muestra
el rango, por ejemplo «2 días a 17 días», y el color corresponde a la unidad
más antigua. El filtro dice «Menos de 15 días», «De 15 a 29 días» y «30 días
o más».

Queda para después la configuración de esos umbrales y el módulo Rotación y
ofertas. Esta fase no cambia el cálculo de ventas ni el historial.

### Ventas

El catálogo agrupa por modelo, talle, color y precio de venta. No agrupa
solo por nombre y no fusiona las unidades en la base. La camisa azul M
muestra stock 2 y los códigos 1028 y 1029. La remera verde XL muestra stock
10 y el rango 1071 a 1080. Un toque elige la unidad disponible más antigua
que todavía no está en el carrito. Otro toque elige la siguiente, hasta
agotar el stock. Escribir o escanear un código elige esa unidad y no la
cambia por otra. El mismo código no entra dos veces. Agregar al carrito no
descuenta el stock. Quitar o vaciar libera la selección.

En el celular, la barra muestra la cantidad y el total, y se puede desplegar
un resumen con número de ítem, código, talle, color e importe. Cobrar queda
siempre visible. En horizontal los filtros arrancan plegados y el catálogo
tiene un área para recorrer. Desde Cobrar, el botón Atrás de Android y
«Productos» vuelven al catálogo con el carrito. Vaciar lo limpia y vuelve al
catálogo. La búsqueda y el lugar del listado se conservan al ir y volver.

Los medios quedan en tres filas: Efectivo, Débito y Crédito; Transferencia y
Billetera virtual; Pago combinado centrado. Efectivo calcula el vuelto al
escribir. Enter o Listo cierra el campo y acerca Confirmar venta, sin
confirmarla. Débito, crédito, transferencia y billetera muestran el importe
y acercan la confirmación. El pago combinado muestra el saldo pendiente.
La venta solo se confirma con el botón.

En escritorio siguen el catálogo de dos columnas, de izquierda a derecha y
de arriba hacia abajo, y el panel de cobro. Las reglas de descuento, caja,
devoluciones e historial no cambiaron.

### Pruebas

`tsc --noEmit` compiló. Un control local verificó la agrupación de 1028 y
1029, el rango 1071 a 1080, la fecha 15/12/2026 y los días 0, 2 y 17 con los
mismos umbrales.

En el navegador, a 1280 × 900: las tarjetas de etiquetas miden unos 52 px,
cargan la miniatura o «Sin foto», y la fecha es DD/MM/AAAA. La selección de
la página 1 sigue al pasar a la página 2. Diez códigos, 1071 a 1080, forman
una hoja A4 de 210 × 297 mm, con cada etiqueta en 50 × 30 mm. Una etiqueta
térmica mide 50 × 30 mm y el documento de impresión tiene esa misma altura.
El logotipo de laboratorio aparece y se oculta con el botón. En ventas, el
catálogo queda en dos columnas, A-Z, con el panel de cobro al lado.

Samsung simulado, 412 × 915: la barra de etiquetas muestra las 10 elegidas y
abrir la vista previa conserva el desplazamiento. La tabla de inventario se
puede desplazar y la foto sigue en 48 px. En ventas, la camisa agrupa 1028
y 1029; dos toques eligen uno y después el otro; el tercero queda
inhabilitado. El código 1030 entra exactamente. Repetir 1028 avisa y no lo
cambia. Los medios ocupan las tres filas pedidas, con botones de 40 px.

Samsung simulado, 915 × 412: la tabla entra sin desplazamiento lateral. En
ventas los filtros arrancan plegados, el catálogo se recorre y Cobrar queda
en pantalla. Efectivo con un poncho de $ 32.000 y $ 50.000 recibidos mostró
vuelto $ 18.000 y dejó Confirmar venta a la vista, sin pulsarlo. El pago
combinado cubrió el saldo y también dejó el botón a la vista. Atrás volvió
al catálogo en `/app/ventas` con el carrito. Vaciar lo dejó en cero.

No se confirmó ninguna venta. Siguen 7 ventas, 57 piezas, la 1071 en stock
y las dos cajas principales activas, una por comercio. El navegador de
revisión volvió a bloquear la generación del PDF. Esta comprobación es de
pantalla y de simulación: no es una prueba física de impresora, de escáner
USB ni del Samsung.

### Pendiente de esta fase

- Impresión física en térmica y en A4, y lectura de una etiqueta impresa.
- El gesto de mantener presionado Deshacer, en el Samsung.
- Hoja Oficio, cola de impresión y hojas autoadhesivas parciales.
- Umbrales de antigüedad configurables y el módulo Rotación y ofertas.

No iniciar otra fase sin autorización.

## Fase 4.4 — Estabilización comercial — 17/12/2026

Rama `trabajo/04-4-estabilizacion-comercial`, creada desde `a4bc37d`. No se
fusionó con `main`. No hubo migración. No se confirmaron ventas, no se
tocaron el stock, la caja, las fotografías, Forma, Cloudflare ni el
algoritmo Code 128.

La revisión física en el ordenador y en el Samsung S26 Ultra, con la PWA
instalada, mostró que varias correcciones de la fase 4.3 todavía fallaban
durante el uso. Esta fase corrige esas causas. La comprobación de esta
entrega es de laboratorio simulado. No declara validado el teléfono físico.

### Causas

La tarjeta de una variante solo cambiaba de fondo cuando ya no quedaban
unidades para agregar. Con una de dos en el carrito, la prenda seguía
viéndose libre. El renglón de stock era una sola línea recortada, y una
variante con muchos códigos los repetía todos en la tarjeta.

El video de la cámara vivía en una franja horizontal chica. En vertical
quedaba una imagen alta con bandas negras a los costados. En horizontal
el recuadro se iba a la izquierda. No había una guía para apoyar el código
ni una confirmación que se entendiera si la lectura era instantánea.

En ventas, el catálogo era un hijo con altura fija y desplazamiento propio
dentro de una pantalla que ya ocupaban el encabezado, la caja, el buscador
y los filtros. En horizontal esa altura útil llegaba a unos pocos píxeles.
Abrir los filtros la reducía todavía más.

El cobro repetía el mismo esquema: los artículos y el formulario tenían
cada uno su propio desplazamiento, ambos cortados. En vertical el
formulario de pago combinado se superponía a los artículos.

Al elegir el segundo medio, la pantalla preguntaba si la venta ya se podía
confirmar con el estado anterior, todavía sin ese medio. El desplazamiento
apuntaba a un recuadro interno que no llegaba hasta el botón.

Cobrar y la vista previa de etiquetas cambiaban la pantalla con
`pushState`, fuera del historial de Next. El Atrás de Android salía a
Dashboard, a Inventario o de la aplicación.

En escritorio, cada etiqueta elegida se dibujaba ampliada una debajo de la
otra, dentro de un panel fijo. Con tres o más, los controles quedaban
debajo de ese listado y había dos barras de desplazamiento.

### Ventas

Hay tres estados visibles. Sin unidades en la venta, la tarjeta es blanca.
Desde la primera unidad lleva fondo lila y borde. Cuando ya no se puede
agregar otra, el borde queda más oscuro y el botón se deshabilita, sin
apagar el nombre, la foto ni el precio. El texto queda en renglones
cortos: stock, «En esta venta» y «Restantes». Si los códigos son
consecutivos y hay más de dos, la tarjeta muestra el rango, por ejemplo
«#1071 a #1080». Si no lo son y hay más de tres, muestra el primero, el
último y la cantidad. El resumen del carrito sigue con el código real de
cada unidad.

Ese estado se actualiza al tocar, al escribir el código y al leerlo. Quitar
una unidad vuelve al estado parcial. Vaciar o quitar la última deja el
catálogo sin resaltados. Un código que ya está en el carrito avisa
«Ya estaba» y no lo duplica. La misma lectura, mientras el código sigue
frente a la cámara, se ignora durante un momento para no sumarla dos veces.
Un código distinto entra enseguida.

En el celular el módulo se recorre con el desplazamiento de la página. El
encabezado de Venta, la caja, el buscador y los filtros salen de la zona
visible. La barra de cantidad y Cobrar permanece abajo, y el final del
catálogo puede subir por encima de ella. En horizontal bajo, el encabezado
general de Tienda-Stock se compacta. En escritorio siguen las dos columnas,
cada una con su propio desplazamiento.

### Escáner

Se conserva el lector anterior: `BarcodeDetector` y, si no está, ZXing. No
se agregó una espera artificial. La cámara ocupa la pantalla, con el video
en su proporción real, sin estirarlo ni rotarlo. Una guía horizontal queda
centrada. Cerrar está siempre a la vista. Al reconocer un código, la
pantalla dice, por ejemplo, «Agregado: #1026» y «Buzo gris · M · Gris», y
el catálogo y el carrito se actualizan. Si el navegador informa enfoque
continuo, se pide. Si no lo admite, se abre la cámara igual. Al cerrar, al
salir de la página o al ocultarla, se detienen las pistas.

### Cobro

En el celular hay un solo desplazamiento, de arriba hacia abajo: volver a
productos, vaciar, artículos, descuentos, total, medios, datos del medio,
vuelto o saldo, y Confirmar venta. Esas secciones pueden salir de la zona
visible. Los medios conservan las tres filas.

Escribir un importe no mueve la pantalla. Al terminar con Enter, Ir o
Listo, el campo se cierra y, si el pago ya es válido, la página se acerca
hasta Confirmar venta. Esa tecla no confirma la venta. Elegir el segundo
medio del pago combinado hace lo mismo cuando el saldo queda cubierto.
Débito, crédito, transferencia y billetera siguen habilitando la
confirmación con el total. Las reglas de dinero, descuento y caja no
cambiaron.

### Navegación

Cobrar abre `/app/ventas?cobro=1` con el historial de Next. Atrás y
Productos vuelven al catálogo con las prendas, los resaltados y los
filtros. Vaciar limpia el carrito y regresa al catálogo. En etiquetas,
Ver etiquetas abre `/app/etiquetas?vista=1`. Atrás y Volver al listado
regresan al listado de etiquetas, con la selección. No hay un interceptor
global del botón Atrás.

### Etiquetas

En escritorio el listado queda a la izquierda y se desplaza solo. A la
derecha hay una etiqueta ampliada, Anterior, Siguiente, «Etiqueta N de M»
e Imprimir. Ver todas muestra las elegidas dentro del mismo recuadro, sin
empujar los controles. En A4 se ve una hoja por vez. Diez etiquetas de
50 × 30 mm, con el margen y la separación ya configurados, siguen armando
una sola hoja de 210 × 297 mm en el árbol de impresión. La vista previa no
cambia el código de barras ni los milímetros impresos.

En el celular los formatos se llaman «50 × 30», «60 × 40», «40 × 60» y
«A4». El ancho, el alto y los márgenes están en Opciones avanzadas. La
barra inferior y la vista previa dicen «Imprimir 1 etiqueta» o «Imprimir N
etiquetas». El aviso de encabezados y pies del navegador sigue, en una
línea. En horizontal bajo, el título se compacta y el botón Imprimir queda
en la primera pantalla.

Inventario no se reestructuró. En horizontal simulado la tabla sigue
entrando en el ancho, con fotos de 48 px, fechas DD/MM/AAAA y antigüedad
en días.

### Pruebas

`tsc --noEmit` compiló.

En el navegador del laboratorio, a 1280 × 900, ventas mantiene el catálogo
y el panel de cobro en dos columnas. Etiquetas muestra una etiqueta
ampliada, con Imprimir y los formatos visibles mientras el listado se
desplaza aparte. Con 40 unidades de la página, la vista sigue siendo una
etiqueta. Al pasar a la página siguiente y marcar dos más, la selección
anterior permanece. Diez artículos de impresión quedan en una sección de
210 × 297 mm.

A 412 × 915, el cobro de tres prendas muestra artículos, total, medios y
Confirmar venta en un solo recorrido, sin dos desplazamientos internos.
La vista previa de etiquetas dice «Imprimir 10 etiquetas» y Atrás vuelve a
`/app/etiquetas` con las 10 marcadas. Abrir y cerrar la vista dos veces no
arma un bucle ni lleva a Ventas.

A 915 × 412, el catálogo de ventas se recorre hasta la última prenda con
los filtros plegados y desplegados. El encabezado del módulo sale de la
pantalla. Blaizer #1065 y una unidad del buzo gris quedan resaltados a la
vez. La segunda unidad del buzo deja restantes en cero y deshabilita otro
agregado. Quitar una vuelve al estado parcial. La camisa azul hace lo mismo
con #1028 y #1029. Tres de las diez remeras verdes XL muestran «#1071 a
#1080». Un vestido de $ 44.000 con $ 50.000 recibidos muestra vuelto
$ 6.000. Un carrito de $ 80.000 con $ 40.000 en efectivo y $ 40.000 en
débito muestra saldo pendiente $ 0,00 y deja Confirmar venta visible, sin
pulsarlo. Enter no confirma. A 320 y a 360 px de alto, la última tarjeta
también queda completa por encima de la barra.

La cámara se abrió con un video simulado, no con el Samsung. En las dos
orientaciones la guía queda centrada, el video no se deforma y Cerrar está
a la vista. Al cerrar, la pista queda detenida. Sin permiso, la pantalla
ofrece escribir el código. No se probó el enfoque físico ni la lectura de
un código real por cámara.

El navegador de revisión bloqueó `Page.printToPDF`. La hoja A4 se midió en
el árbol de impresión, no en un PDF. No se abrió el teclado virtual del
teléfono; el cobro reserva espacio cuando el navegador informa el teclado.

No se confirmó ninguna venta. Siguen 7 ventas, 57 piezas, la 1071 en stock
y las dos cajas principales activas, una por comercio.

Las capturas quedaron en `evidencias/laboratorio/capturas/`, con los
nombres `fase44-ventas-una-de-dos.png`,
`fase44-ventas-horizontal-desplazado.png`,
`fase44-ventas-filtros-horizontal.png`, `fase44-escaner-vertical.png`,
`fase44-escaner-horizontal.png`, `fase44-cobro-combinado.png`,
`fase44-etiquetas-escritorio.png` y `fase44-etiquetas-movil-termica.png`.

### Pendiente de esta fase

- Recorrido físico en el ordenador y en el Samsung S26 Ultra con la PWA
  instalada: resaltado, desplazamiento horizontal, cobro combinado, Atrás
  y etiquetas.
- Enfoque de la cámara trasera y lectura real de un código impreso.
- Impresión física y un PDF generado por el diálogo del navegador.
- El gesto de mantener presionado Deshacer.

## Fase 4.5 — Ajustes finales de experiencia comercial

Rama `trabajo/04-5-ajustes-finales-comerciales`, desde `9ba3417`.

El propietario aprobó en el ordenador y en el Samsung S26 Ultra la mayor
parte de la fase 4.4. Esta fase no rehace esas funciones. Solo corrige lo
que las pruebas físicas dejaron pendiente.

### Causas

Para quitar una prenda elegida por error había que entrar a Cobrar. La
tarjeta no tenía una acción distinta de agregar.

El aviso «Agregado: #1065» vivía en el estado del lector y no se reemplazaba
al quitar esa unidad. Tampoco caducaba.

Atrás desde el catálogo vuelve al módulo anterior, como corresponde, pero
el carrito solo existía en memoria. Salir de Ventas lo descartaba sin aviso.

En el pago combinado, al terminar el primer importe la pantalla no se
movía hasta el segundo medio. El desplazamiento a Confirmar venta, ya
aprobado, ocurría recién al elegir ese segundo medio.

El escáner decodificaba el fotograma completo. La guía blanca era solo un
dibujo: un código visible fuera del recuadro podía agregarse.

«Ver todas» metía las etiquetas en una columna y las achicaba para que
entraran en un alto fijo. El botón de la barra decía «Imprimir N etiquetas»
y, al alargarse, se superponía con el contador.

### Correcciones

En cada tarjeta con unidades elegidas hay una X arriba a la derecha. Quita
la última unidad agregada de esa variante, actualiza el total y el
resaltado, y no abre el cobro. Tocar la tarjeta sigue agregando si hay
stock. En el resumen, cada código tiene su propia X.

El aviso de agregado se reemplaza por «Quitado: #código» y desaparece a
los 3,2 segundos. Vaciar la venta borra los avisos.

El carrito se guarda en `sessionStorage`, separado por usuario y comercio,
sin precios. Al volver a Ventas se revalida contra el catálogo actual. Hay
un aviso para continuar o descartar. Vaciar y confirmar una venta borran
el borrador. Cerrar sesión también. No se intercepta Atrás.

Al terminar el primer importe del pago combinado, con Ir, Listo o Enter,
se cierra el campo y la pantalla se desplaza hasta el segundo medio. No
se mueve mientras se escribe y no confirma la venta.

La cámara recorta el interior de la guía y solo decodifica ese recorte.
La guía se recalcula con el video, el marco, `object-fit` y la orientación.
Si hay más de un código distinto dentro del recorte, no se agrega ninguno
y se pide acercar uno solo. ZXing revisa el recorte completo y sus dos
mitades. Cerrar la cámara detiene la pista.

Con una etiqueta no aparecen Anterior, Siguiente, «Ver todas» ni
«Etiqueta 1 de 1». Con dos o más, la vista es una cuadrícula de hasta dos
columnas. El tamaño sale del formato y del ancho disponible, no de la
cantidad: se agregan filas. Se puede ampliar una etiqueta y volver a la
cuadrícula. La impresión térmica sigue siendo una etiqueta por hoja, en
milímetros. La A4 conserva la hoja de 210 mm con la grilla física.

La barra inferior es «cantidad · Ver etiquetas · Imprimir». El botón dice
siempre «Imprimir». Con cero elegidas, esas acciones quedan deshabilitadas.

### Pruebas

`tsc --noEmit` compiló.

En el laboratorio, sin confirmar ventas:

- Se agregaron #1026 y #1065 y se quitó el blazer desde la tarjeta. Quedó
  1 prenda, $ 28.000, el buzo resaltado y el blazer sin resaltar. El aviso
  pasó a «Quitado: #1065». Con dos unidades del buzo, la X quitó #1027, la
  última agregada. La X del resumen quitó #1026 y dejó #1027.
- El aviso «Agregado: #1028» estaba visible al instante y ya no estaba a
  los 3,6 segundos.
- Cobrar y Atrás volvió al catálogo con la selección. Otro Atrás fue a
  Inventario. Al regresar a Ventas, el borrador seguía: «Hay una venta en
  preparación», con continuar y descartar. Vaciar dejó el carrito en cero,
  borró el borrador y limpió los avisos.
- Con un total de $ 28.000 se escribió 10000 y se pulsó Enter. El segundo
  medio entró en pantalla y Confirmar venta siguió deshabilitado. Al elegir
  Débito se mostraron $ 10.000 y $ 18.000, saldo $ 0, y Confirmar venta
  visible. No se pulsó.
- Un video con #1065, #1026 y #1027 dejó los laterales fuera de la guía y
  el del centro adentro. Solo se agregó el del centro. Con dos códigos
  dentro del recorte no se agregó ninguno y apareció el aviso de acercar
  uno solo. Al girar a 915 × 412 la guía siguió dentro de la imagen y solo
  se aceptó el código interior. Al cerrar, la pista quedó detenida. ZXing
  también decodificó, fuera del navegador, el recorte como 1026 y los
  laterales como 1065 y 1027 cuando el recorte era cada uno de ellos.
- Etiquetas: 1 unidad no muestra controles inútiles y deja Volver, la
  vista, los formatos, el contenido e Imprimir en una pantalla de
  412 × 915. Con 2, 3, 4, 10 y 40, en el mismo celular, cada etiqueta midió
  188 × 113 px. En 1280 × 900 midieron 154 × 92 px y en 1600 × 1000,
  210 × 126 px, todas iguales dentro de cada pantalla. La barra, con 0, 40
  y a 360 px de ancho, mantiene «Imprimir» sin superponerse. La última fila
  puede quedar por encima de la barra. La impresión de 40 térmicas conserva
  40 artículos de 50 × 30 mm. En A4, 40 etiquetas arman 2 hojas de 210 mm,
  la primera con 24. Volver desde la vista previa regresa al listado.

No se recorrió el Samsung. La cámara de prueba fue un video generado, no
la cámara trasera. No se generó el PDF: el navegador de revisión bloquea
`Page.printToPDF`. No se abrió el teclado virtual del teléfono; Enter sobre
el importe hace el mismo cierre de edición.

Siguen 7 ventas, 57 piezas, la 1071 en stock y las dos cajas principales
activas. Next, Forma y la API del laboratorio responden.

Las capturas están en `evidencias/laboratorio/capturas/`:
`fase45-a-quitar-blazer.png`, `fase45-a-resumen-codigo.png`,
`fase45-b-borrador.png`, `fase45-c-combinado.png`,
`fase45-d-escaner-guia.png`, `fase45-e-una-etiqueta.png`,
`fase45-e-cuadricula-40.png`, `fase45-e-escritorio-40.png`,
`fase45-e-barra-40.png` y `fase45-e-barra-360.png`.

### Pendiente físico

- Repetir en el ordenador y en el Samsung S26 Ultra: la X del catálogo, el
  borrador al salir, el segundo medio del pago combinado, la guía del
  escáner con etiquetas impresas y la cuadrícula.
- Impresión física y el PDF del navegador.

## Fase 4.5.1 — Barra exterior de Etiquetas

El propietario aprobó la fase 4.5. En escritorio quedaban tres
desplazamientos verticales: el listado, la vista previa y el marco
general.

La causa era la altura fija de las dos columnas, `100dvh - 7.5rem`. Esa
medida no descuenta el título de la página ni el relleno del marco, así
que el conjunto desbordaba el área principal y aparecía una tercera barra.

En escritorio, Etiquetas ocupa el alto disponible y solo se desplazan el
listado y la vista previa. En el celular angosto la página sigue
desplazándose entera. No se cambió el marco de la aplicación ni la
impresión.

En 1280 × 900, con 1, 2, 10 y 40 etiquetas, el marco general no desborda.
Los dos paneles se recorren hasta el final e Imprimir queda a la vista.
Las 40 etiquetas térmicas siguen en 50 × 30 mm. En 412 × 915 el
desplazamiento es el de la página y la última fila queda sobre la barra.
En 915 × 412 no aparece la barra exterior.

## Cierre de jornada — 17/12/2026

La revisión comercial de la Fase 4 concluyó. El punto de continuidad
funcional es `372c5aa`, en `trabajo/04-5-ajustes-finales-comerciales`.
Este cierre solo documenta ese punto. No se fusionó con `main`. `main`
sigue en `141be2b`. No se publicó en producción.

### Fase 4, completada

| Fase | Rama | Commit |
| --- | --- | --- |
| 4.1 Etiquetas Code 128 | `trabajo/04-1-etiquetas-codigos-barras` | `76d0283` |
| 4.2 Etiquetas y fotos del carrito | `trabajo/04-2-etiquetas-ventas` | `e077143` |
| 4.3 Impresión, inventario y cobro | `trabajo/04-3-experiencia-comercial` | `a4bc37d` |
| 4.4 Catálogo, cobro y etiquetas en el celular | `trabajo/04-4-estabilizacion-comercial` | `9ba3417` |
| 4.5 Ajustes finales comerciales | `trabajo/04-5-ajustes-finales-comerciales` | `cee0046` |
| 4.5.1 Sin la barra exterior de Etiquetas | misma rama | `372c5aa` |

El propietario aprobó en el ordenador y en el Samsung S26 Ultra el
catálogo, el cobro, el escáner y las etiquetas de la fase 4.5, y aceptó
`372c5aa` como continuidad. Quedan sin validación definitiva la impresión
física y el PDF del diálogo del navegador.

Las correcciones comerciales de esta jornada: quitar una unidad desde el
catálogo, avisos que se van, borrador de la venta por sesión, el segundo
medio del pago combinado a la vista, la guía del escáner como zona real de
lectura, la cuadrícula de etiquetas, el botón Imprimir estable y la
desaparición del desplazamiento exterior.

### Laboratorio al cierre

Siguen 7 ventas, 57 piezas, 28 fotografías, 1 vidriera, 16 activos de
Forma, 9 revisiones, 32 trabajos y 8 comprobantes. La unidad 1071 está
`en_stock`. Las dos cajas principales están activas. La sesión abierta es
la de Tienda Alfa, con efectivo inicial $ 10.000. No se cerró ni se
reescribió. Migraciones `0001` a `0014`.

Respaldo nuevo, sin pisar los anteriores:

`D:\Proyectos_respaldos\Tienda-Stock\2026-12-17_21-54`

Los pesos de BiRefNet Lite no se copiaron de nuevo. Siguen en
`D:\Proyectos_respaldos\Tienda-Stock\Forma_2A10-7_2026-12-14_19-19-13`.
`configuracion/.env.lab` queda solo en el respaldo privado.

### Cómo reanudar

Docker Desktop en marcha. Desde `D:\Proyectos\Tienda-Stock-wt-02a6`:

```
powershell -File scripts\laboratorio\iniciar.ps1
powershell -File scripts\laboratorio\iniciar-app.ps1
powershell -File scripts\laboratorio\iniciar-forma.ps1
```

La API queda en http://127.0.0.1:54741, la aplicación en
http://127.0.0.1:3000 y Forma en http://127.0.0.1:18766/estado. El túnel
lo reabre Codex. No ejecutar semillas ni `seguridad.spec.ts` contra este
laboratorio.

### Próxima etapa, no autorizada

Fase 5.1 — integración experimental del asistente de identificación de
prendas que Codex desarrolló en la Fase 2A.13. No está iniciada.

## Fase 4.5.2 — Barra horizontal de la vista previa

Reanudación del 21/12/2026 desde `8000f09`. El respaldo
`D:\Proyectos_respaldos\Tienda-Stock\2026-12-17_21-54` no se restauró:
los volúmenes seguían íntegros. Siguen 7 ventas, 57 piezas, la unidad
1071 en stock y las dos cajas principales activas.

En el monitor de 1707 px de ancho, la columna de vista previa mostraba
una barra horizontal. La columna mide el ancho disponible y arma la
cuadrícula con ese número. El ancho real queda en una fracción de píxel,
y Chrome dibuja la barra aunque el contenido entre. Además, la etiqueta
sin escalar mide 50 mm y, al achicarse, ese ancho de diseño seguía
ocupando lugar dentro del recuadro.

La cuadrícula ahora usa el ancho entero disponible y reparte las
columnas sin pasarse. Cada etiqueta queda en un recuadro del tamaño
visual, y el dibujo en milímetros se escala adentro. No se ocultó un
contenido que sobresaliera. La impresión sigue en 50 × 30 mm, y A4 con
40 etiquetas de esa medida sigue armando 2 hojas, la primera con 24.

En 1280 × 900, 1600 × 1000 y 1920 × 1080, con 0, 1, 2, 3, 10 y 40
etiquetas y con los cuatro formatos, la vista previa no se desplaza en
horizontal. El listado y la vista previa llegan hasta el final e
Imprimir queda a la vista. En 360 × 800 y 412 × 915 la página se
desplaza entera. En 412 la vista previa muestra 40 etiquetas de 188 px.
Volver conserva las 40 elegidas. En 915 × 412 no aparece la barra
exterior.

El navegador de revisión sigue sin generar el PDF. La impresión física
queda para la revisión del propietario.

Las capturas están en `evidencias/laboratorio/capturas/`:
`fase452-1280-40.png`, `fase452-1600-40.png`, `fase452-1920-40.png`,
`fase452-despues-1707-40.png`, `fase452-360.png`, `fase452-412.png`,
`fase452-412-vista.png` y `fase452-915x412.png`.

No iniciar otra fase sin autorización.

## Fase 4.5.3 — Impresión A4 y plantillas troqueladas

Partida: `e40c0fa`, con la Fase 4.5.2 aprobada. No se tocaron Ventas,
Inventario, Cloudflare ni Forma. Siguen 7 ventas, 57 piezas, la unidad
1071 en stock y las dos cajas principales. No se ejecutaron semillas
ni se reinició la base.

### Causa

En A4 la hoja estaba fija en vertical. `@page` pedía siempre
210 × 297 mm, el contenedor medía 210 mm de ancho y 297 mm de alto, y
las columnas y filas se calculaban con esos lados. El diálogo de Edge
podía pedir orientación horizontal, pero Tienda-Stock no recalculaba
la grilla. La vista previa seguía en vertical porque el tamaño de
página y la capacidad no dependían de esa elección.

### Solución

La orientación se elige dentro de Tienda-Stock: vertical, horizontal
o automática. La automática usa la orientación que entra más
etiquetas; si empatan, queda vertical. Con 50 × 30 mm, margen 8 mm y
separación 2 mm, el cálculo da 3 × 8 = 24 en vertical y 5 × 6 = 30 en
horizontal. Esos números salen de las medidas, no de constantes.

La hoja libre sigue usando un margen y una separación. Antes de
imprimir se ven columnas, filas, capacidad y hojas necesarias. El
tamaño de `@page` y las coordenadas de cada etiqueta siguen la
orientación resuelta.

Las plantillas troqueladas se guardan en `plantillas_etiqueta`, con
la migración aditiva `0015`. Cada comercio ve solo las suyas. Se
pueden crear, editar, elegir y borrar. Cualquier integrante que abre
Etiquetas puede hacerlo, igual que con la impresión. La plantilla
conserva orientación, márgenes, separaciones, filas y columnas. No se
recentra ni se cambia sola. Si faltan etiquetas, las posiciones
restantes quedan vacías. Esta fase empieza siempre en la primera
posición.

La hoja de referencia muestra el contorno, la medida, los márgenes,
las separaciones y el aviso de que no reemplaza la comprobación con
la imprenta. Las etiquetas comerciales no llevan esas líneas.

La térmica sigue en 50 × 30, 60 × 40 y 40 × 60, una etiqueta por
página.

### Pruebas

`app/tests/etiquetas-a4.spec.ts` pasó en Chromium y en Edge. Cubrió
vertical, horizontal, automática, otras medidas y márgenes, 1, 10,
24, 25, 30, 31 y 40 etiquetas, plantilla completa e incompleta,
persistencia, aislamiento entre Alfa y Beta, coordenadas, códigos
distintos y la térmica. En escritorio las dos columnas siguen con
desplazamiento vertical propio y no hay barra horizontal. En 412 ×
915 y 915 × 412 tampoco desborda.

Los PDF de muestra quedaron en `evidencias/laboratorio/pdfs/`:
A4 vertical 210 × 297 mm, A4 horizontal 297 × 210 mm, referencia
vertical y térmica en las tres medidas. Las capturas están en
`evidencias/laboratorio/capturas/`, con prefijo `fase453-`.

Esto no valida una impresión física. El propietario tiene que
probar el papel, los márgenes reales y la hoja troquelada.

### Pendiente

Queda para más adelante aprovechar una hoja ya empezada, eligiendo
las posiciones libres. No iniciar la Fase 5.1 sin autorización.

## Fase 4.5.4 — Centrado y simetría de impresión A4

Partida: `8734e85`. La revisión física confirmó la orientación
automática y las 30 etiquetas de 50 × 30 mm en A4 horizontal. La
grilla quedaba corrida porque el margen mínimo se aplicaba a los
cuatro lados y el sobrante quedaba a la derecha y abajo.

La capacidad sigue calculándose con el margen mínimo. Después, el
espacio que sobra se reparte en partes iguales. No se achican las
etiquetas, no se agrandan las separaciones y no cambia la cantidad
por hoja. Con 50 × 30 mm y separación 2 mm, la hoja horizontal queda
con márgenes de 19,5 mm a los lados y 10 mm arriba y abajo. La
vertical queda con 28 mm y 21,5 mm.

La impresión parcial y la última hoja usan la cuadrícula completa.
Una sola etiqueta sigue en la primera posición de esa grilla.

Al crear una plantilla, «Centrar distribución» viene marcado y
muestra los márgenes resultantes. Se pueden desmarcar para cargar
márgenes distintos. Las plantillas ya guardadas no se recalculan.

La hoja de referencia usa las mismas coordenadas que la impresión
comercial. La térmica no cambió. La orientación sigue eligiéndose
en Tienda-Stock.

`app/tests/etiquetas-a4.spec.ts` pasó. Comprobó las medidas, las
coordenadas, la rotación de 180 grados, hojas completas e
incompletas, la plantilla centrada, la plantilla asimétrica y la
térmica. Los PDF están en `evidencias/laboratorio/pdfs/` con
prefijo `fase454-`. Las capturas están en
`evidencias/laboratorio/capturas/` con el mismo prefijo.

Siguen 7 ventas, 57 piezas, la unidad 1071 en stock y las dos
cajas. Esta comprobación no reemplaza la impresión física.
No iniciar otra fase sin autorización.

## Fase 5.1 — Asistente experimental de identificación

Partida: `c1798a9`, rama `trabajo/05-1-asistente-identificacion`.
Se reutilizó el motor de la Fase 2A.13, sin volver a descargar pesos ni
modificar la investigación. El catálogo 1.0.0, el índice y los vectores
quedaron en `asistente/recursos/`. Los pesos y el entorno Python siguen
fuera de Git, en las rutas configurables de `.env.lab`.

El trabajador escucha solo en `127.0.0.1:18768`, carga el modelo una vez
y admite una inferencia por vez. Next.js lo llama desde
`/api/asistente/sugerir`, con sesión y solo para el comercio habilitado.
La prueba nace apagada: hace falta `ASISTENTE_EXPERIMENTAL=1`.

En el ingreso, la foto original no se altera. El navegador manda una copia
reducida y muestra hasta tres sugerencias. Aceptar completa únicamente los
campos vacíos. No se infieren talle, marca, precio, cantidad ni género, y
no se guarda mercadería por el reconocimiento. Si el asistente está
apagado, vencido u ocupado, el ingreso manual sigue.

Con el modelo cargado, la inferencia quedó entre 94 y 150 ms y el adaptador
en el navegador entre 196 y 230 ms. El arranque en frío fue de unos 6,5 s.
El asistente usa cerca de 991 MiB y Forma, tras segmentar, cerca de 2,1 GiB.
Juntos superan 3 GiB. El detalle está en `ASISTENTE.md`.

`app/tests/asistente.spec.ts` pasó: sugerencias, aceptación sin pisar lo
escrito, cambio de foto, otro comercio, foto inválida, ingreso manual y
las vistas 360, 412 y 915. Las capturas están en
`evidencias/laboratorio/capturas/` con prefijo `fase51-`. No se probó un
teléfono físico. Siguen 7 ventas, 57 piezas, la unidad 1071 en stock y
las dos cajas principales. No se fusionó `main` ni se publicó.
No iniciar la Fase 5.2 sin autorización.

## Fase 5.1.1 — Estabilización del asistente

Partida: `4843e85`. La auditoría no encontró defectos críticos. Se
corrigieron el calentamiento, el plazo completo de 1500 ms, el tope real
del cuerpo, el apagado que podía alcanzar otro worktree y el reemplazo
entre sugerencias sin pisar lo escrito a mano.

El trabajador ahora dice `inicializando` en el registro, calienta el
modelo con una imagen gris en memoria y solo después abre
`127.0.0.1:18768` y queda `disponible`. El calentamiento midió 183 ms.
La primera solicitud posterior midió 116 ms. Antes, esa primera llamada
había llegado a 7 s.

El adaptador cuenta el tiempo desde que recibe la solicitud. Si la
consulta de categorías no entra en el resto, descarta el resultado. Una
inferencia ya iniciada no se corta: el trabajador queda ocupado hasta
terminar. Con una demora de prueba, la respuesta venció a los 1548 ms y
la simultánea respondió `ocupado` a los 76 ms.

La copia para el asistente compone el PNG transparente sobre blanco,
aplica la orientación y no pasa de 1400 px. La foto original no cambia.
La pantalla de estado ya no toca la caché de Sharp.

`app/tests/asistente.spec.ts` y `app/tests/asistente-limites.spec.ts`
pasaron, junto con `probar-identidad-asistente.ps1`. Con el asistente
apagado, el ingreso manual sigue. Forma respondió a la vez. Las capturas
nuevas están en `evidencias/laboratorio/capturas/` con prefijo `fase51-`
y `fase511-apagado.png`.

Siguen 7 ventas y la unidad 1071 en stock. Las dos cajas principales
siguen. Hay 67 piezas: a las 19:31 quedaron cargadas 10 unidades «Top»,
códigos 1081 a 1090. Esta fase no las creó ni las borró. No se fusionó
`main` ni se publicó. No iniciar otra fase sin autorización.

## Fase 5.1.2 — Estabilización de la vidriera

Partida: `4053c4f`. No se repitió la investigación neuronal.

El botón quedaba en «Guardando…» porque `useFormStatus` seguía pendiente
cuando `revalidatePath` cambiaba la clave del formulario y React lo volvía
a montar. El aviso de éxito vivía en otro estado, así que aparecía igual.
Ahora el envío lo controla el panel: empieza en «Guardando…», termina en
«Guardar vidriera» aunque la respuesta falle, no acepta un segundo envío
mientras el primero sigue, y muestra el error sin borrar lo escrito. Si
guarda, los campos pasan a mostrar la fila leída de Supabase.

El borrador de la vista previa solo vuelve al formulario al regresar de
esa vista. Un refresco de `/app/vidriera` muestra lo persistido y no pisa
un cambio que todavía no se guardó. La vidriera pública no entra en la
caché de la PWA. El resto de las cachés sigue igual.

Un número con código de país, o un celular argentino con el `15`
(`011 15 1234 5678`, `+54 9 11 1234-5678`), se guarda como dígitos
internacionales. Un número nacional de 8 a 15 dígitos sin esa marca se
conserva tal cual: no es unívoco y no se le agrega `54` ni `9`. El
formulario muestra el ejemplo `54911 1234 5678`. El enlace `wa.me` usa
los dígitos guardados. No se envían mensajes ni se usa la API empresarial.

El documento declara `es-AR`. Los nombres, categorías, marcas, precios y
la antigüedad, y los botones del visor («Alejar», «Tamaño real»,
«Acercar», «Cerrar foto»), llevan `translate="no"`. El precio y la
antigüedad ya usaban formato argentino; con la traducción desactivada no
había otro error que corregir.

En el ingreso, «Guardar y mostrar en la vidriera» autoriza solo la
fotografía de esa carga y, si lo hace el dueño, deja el modelo en `listo`
y visible. Si no se marca, la prenda queda en stock y esa foto no queda
autorizada. No cambia fotos de otras variantes ni publica mercadería que
ya existía. Si falta la foto o no es el dueño, el aviso dice por qué.

La composición PNG sobre blanco sigue en `copiaReducida` de
`app/app/app/ingreso/asistente.tsx`. La consulta de estado del asistente
no importa Sharp ni toca su caché. No se volvieron a implementar.

`app/tests/vidriera-estabilidad.spec.ts` pasó: normalización, guardado
correcto y fallido, lectura en otra sesión, vista previa, 1280, 412×915
y 915×412, publicación real, foto de otra variante sin autorizar y los
botones del visor. Las
capturas nuevas usan el prefijo `fase512-`. Las prendas de prueba se
borraron. Siguen 7 ventas, 67 piezas, la unidad 1071 en stock y las dos
cajas principales. La configuración comercial de Alfa quedó como estaba.
No se fusionó `main` ni se publicó. No iniciar otra fase sin autorización.

## Fase 5.1.3 — País y WhatsApp comercial

Partida: `ada0ef0`.

La vidriera pide contacto, país y WhatsApp. El selector muestra bandera,
nombre y prefijo, y se busca por nombre o prefijo. El catálogo es el de
`libphonenumber-js`, con todos los países. Una configuración nueva arranca
en Argentina. El país elegido se guarda con el código ISO. El prefijo
queda fuera del campo del número y cambia al elegir otro país.

El número se valida con esa biblioteca, sin servicios externos. En
Argentina, `11 1234 5678`, `011 1234 5678`, `011 15 1234 5678`,
`11 15 1234 5678`, `+54 9 11 1234 5678` y `5491112345678` quedan
`5491112345678`. También se contemplan códigos de área del interior.
Si el número pegado es de otro país, el aviso lo dice y se puede cambiar
el país. Un número inválido no se guarda. El prefijo no se duplica.

La migración `0017` agrega `whatsapp_pais` y no reescribe los números
existentes. Un número internacional se identifica al abrir la pantalla.
Si no se puede saber el país, se pide confirmación y el número guardado
sigue igual hasta que el comercio lo confirme. El enlace `wa.me` usa los
dígitos internacionales, sin signo más. El mensaje de consulta no cambió.
Un formato válido no afirma que el número tenga WhatsApp.

`app/tests/vidriera-whatsapp.spec.ts` pasó, junto con las pruebas de la
vidriera y `tsc`. Cubrió Argentina, Uruguay, Chile, Paraguay, Brasil,
España y Estados Unidos, dos sesiones, Alfa y Beta, y las vistas 1280,
412×915 y 915×412. Las capturas usan el prefijo `fase513-`. El número
comercial de Alfa quedó como estaba. Siguen 7 ventas, 67 piezas y la
unidad 1071 en stock. No se fusionó `main` ni se publicó. No iniciar la
Fase 5.2.

## Cierre de jornada — 21/12/2026

El propietario terminó las pruebas físicas y autorizó el cierre. El punto
funcional aceptado es `dd08cf9`, en
`trabajo/05-1-asistente-identificacion`. Este cierre documenta ese punto.
No se fusionó ninguna rama. `main` y `origin/main` siguen en `141be2b`.
No se publicó la aplicación. Los worktrees se conservan.

### Puntos de control

| Fase | Commit |
| --- | --- |
| 4.5.4 Centrado y simetría A4 | `c1798a9` |
| 5.1 Asistente experimental | `4843e85` |
| 5.1.1 Estabilización del asistente | `4053c4f` |
| 5.1.2 Estabilización de la vidriera | `ada0ef0` |
| 5.1.3 País y WhatsApp comercial | `dd08cf9` |

Los cinco commits están en la rama de trabajo. Al empezar el cierre, local
y GitHub coincidían en `dd08cf9` y el árbol estaba limpio.

### Qué quedó hecho

En Etiquetas se corrigieron los desplazamientos vertical y horizontal. La
orientación A4 es automática. La distribución queda centrada y simétrica.
Las plantillas troqueladas se guardan en `plantillas_etiqueta`.

El asistente usa Marqo-FashionSigLIP de forma experimental. Forma y el
asistente son independientes. El modelo se calienta antes de abrir el
puerto. El plazo objetivo es 1500 ms y hay una sola inferencia a la vez.
Lo escrito a mano no se pisa.

La vidriera estabilizó el guardado y la sincronización entre sesiones. El
documento declara `es-AR`. La publicación desde el ingreso es explícita.
El WhatsApp tiene selector internacional de países y se normaliza con
`libphonenumber-js`.

Las migraciones incorporadas en esta jornada son `0016_vidriera_ingreso`
y `0017_vidriera_pais`. `0015` sigue siendo `plantillas_etiqueta`.

### Pruebas automatizadas

Quedaron registradas en cada fase: `etiquetas-a4.spec.ts`,
`asistente.spec.ts`, `asistente-limites.spec.ts`,
`probar-identidad-asistente.ps1`, `vidriera-estabilidad.spec.ts`,
`vidriera-whatsapp.spec.ts` y `tsc`. Esas pruebas no reemplazan la
revisión física.

### Revisión física del propietario

El propietario confirmó que el asistente identificó un Top. También
confirmó que la configuración internacional de WhatsApp funciona en la
computadora y en el Samsung S26 Ultra, con un número nacional argentino.
Esta documentación no guarda ese número.

### Laboratorio al cierre

Lectura del 21/12/2026, sin modificar filas:

- 7 ventas
- 67 piezas
- unidad 1071 `en_stock`
- 2 cajas principales activas, Tienda Alfa y Tienda Beta
- 10 unidades Top chocolate, talle S, códigos 1081 a 1090, en stock
- 29 fotografías, las 29 con objeto en Storage
- 10 fotografías del modelo Top, las 10 autorizadas para publicar
- 9 activos de Forma y 9 revisiones, con sus objetos en Storage
- 1 vidriera, la de Tienda Alfa, activa; WhatsApp guardado con país `AR`
- 0 plantillas de etiqueta guardadas
- migraciones `0001` a `0017`

La sesión abierta sigue siendo la de Tienda Alfa, Caja principal, con
efectivo inicial $ 10.000. No se cerró ni se reescribió.

### Pendiente

Siguen pendientes la impresión física, la calibración del papel y de la
hoja troquelada, y el aprovechamiento de una hoja ya empezada.

`PLAN.md` define la Fase 5 como reportes y tablero. No define una Fase
5.2. El alcance de la próxima jornada queda pendiente de decisión del
propietario. No iniciar ninguna fase nueva.

### Cómo reanudar el 22/12/2026

No restaurar el respaldo encima de los volúmenes. No ejecutar semillas,
`restaurar-datos.ps1`, `supabase db reset` ni `seguridad.spec.ts`.

Con Docker Desktop en marcha, desde `D:\Proyectos\Tienda-Stock-wt-02a6`:

```powershell
powershell -File scripts\laboratorio\iniciar.ps1
powershell -File scripts\laboratorio\estado.ps1
powershell -File scripts\laboratorio\iniciar-forma.ps1
powershell -File scripts\laboratorio\iniciar-asistente.ps1
powershell -File scripts\laboratorio\estado-asistente.ps1
powershell -File scripts\laboratorio\iniciar-app.ps1
```

`iniciar.ps1` levanta Supabase y escribe `app/.env.lab`. No borra
volúmenes. La API tiene que responder en `http://127.0.0.1:54741`.
Forma escucha en `127.0.0.1:18766` y el asistente en `127.0.0.1:18768`,
después del calentamiento. Next.js se inicia al final, para leer las
variables de Forma y del asistente, y queda en `http://127.0.0.1:3000`.
Comprobar `http://127.0.0.1:18766/estado`, `http://127.0.0.1:18768/estado`
y `http://127.0.0.1:3000`. El túnel lo reabre Codex.

El respaldo de este cierre se crea después del commit documental, en
`D:\Proyectos_respaldos\Tienda-Stock\`, con la fecha 2026-12-21 y la hora
real. Los respaldos anteriores no se pisan.

## Fase 4 — Devoluciones y reingreso — 29/12/2026

Se reanudó el laboratorio y se implementó la Fase 4 de `PLAN.md` en
`trabajo/04-devoluciones-reingreso`, desde `ccd569e`. No se inventó una
fase 5.2. No se modificó `main`. No se tocaron Forma, el asistente, la
vidriera, WhatsApp ni Etiquetas.

La venta original se conserva. La devolución usa el importe histórico,
reingresa la misma pieza o la manda a merma, y registra el reintegro.
El cambio vincula la entrega nueva. El detalle está en `DEVOLUCIONES.md`.

Migraciones aplicadas en el laboratorio: `0018` y `0019`.

`npx tsc --noEmit` pasó. `tests/devoluciones.spec.ts` pasó 5 pruebas
sobre Tienda Beta. Después quedaron 7 ventas, 67 piezas, 29 fotografías
y dos cajas. La caja abierta de Tienda Alfa siguió con efectivo inicial
10000.

Pendiente de esta fase, sin iniciar otra: política configurable por
comercio, promociones completas, reportes de varias sesiones, factura y
reintegro externo. No iniciar Reportes sin autorización.

## Correcciones de auditoría de devoluciones — 29/12/2026

Sobre `ca947f0`, en `trabajo/04-devoluciones-reingreso`, se corrigieron
C-01, C-02 e I-01 a I-04. El crédito del canje ya no se registra como
descuento. La base reconstruye el reintegro. Pendiente y realizado quedan
separados. Las pruebas corrieron en `tienda_devoluciones_prueba` y esa
base se borró. El laboratorio del propietario conservó 7 ventas, 67
piezas, 29 fotografías y las dos cajas.

## Cierre técnico de devoluciones — 29/12/2026

Sobre `2cc727f`, en `trabajo/04-devoluciones-reingreso`, se resolvieron
los tres hallazgos restantes. El laboratorio se leyó y no tenía
devoluciones comerciales. Las migraciones `0022` y `0023` reconstruyen
datos anteriores solo si la evidencia alcanza, serializan los reintegros
de una misma operación y unifican el desempate de centavos. Las pruebas
corrieron en `tienda_devoluciones_prueba` y esa base se borró.
`npx tsc --noEmit` pasó. El laboratorio conservó 7 ventas, 67 piezas,
29 fotografías y las dos cajas. La caja abierta de Tienda Alfa siguió
con efectivo inicial 10000. No se inició otra fase.

## Mejora de interfaz de reintegros — 29/12/2026

Sobre `3b2e007`, en `trabajo/04-devoluciones-reingreso`, el dueño puede
repartir un reintegro de dos medios con un deslizador. Los cálculos van
en centavos. Se revisaron el escritorio y el celular, sin confirmar
operaciones. El laboratorio conservó 7 ventas, 67 piezas, 29 fotografías
y las dos cajas. No se inició otra fase.

## Ajustes finales de devoluciones — 29/12/2026

Sobre `89cd3b9`, en `trabajo/04-devoluciones-reingreso`, se sincronizó
el reparto excepcional cuando cambia el importe y el deslizador pasó a
intervalos de $100 en pesos argentinos. El efectivo, a izquierda o a
derecha, queda en múltiplos de $100 durante el desplazamiento. La
edición manual conserva centavos. La presentación oculta decimales
cuando el importe es entero. Se revisaron escritorio y celular, sin
confirmar operaciones. `npx tsc --noEmit`,
`scripts/laboratorio/probar-reparto-ui.mjs` y
`scripts/laboratorio/probar-devoluciones.mjs` pasaron. El laboratorio
conservó 7 ventas, 67 piezas, 29 fotografías y las dos cajas. No se
inició otra fase.

## Cierre de jornada — 29/12/2026

El propietario terminó las pruebas físicas de la jornada y autorizó el
cierre. El punto funcional es `7e6a62c`, en
`trabajo/04-devoluciones-reingreso`. Este cierre documenta ese punto.
No se fusionó ninguna rama. `main` y `origin/main` siguen en `141be2b`.
No se publicó la aplicación. Los worktrees se conservan.

### Puntos de control

| Paso | Commit |
| --- | --- |
| Fase 4, devoluciones y reingreso | `ca947f0` |
| Correcciones de auditoría | `2cc727f` |
| Cierre técnico | `3b2e007` |
| Deslizador de dos medios | `89cd3b9` |
| Ajustes finales de interfaz | `7e6a62c` |

Al empezar el cierre, local y GitHub coincidían en `7e6a62c` y el árbol
estaba limpio.

### Decisiones comerciales

1. El cambio es un canje en la misma operación.
2. El descuento general se reparte en proporción y queda la condición
   comercial de la venta.
3. El reintegro sugerido es proporcional. El dueño puede cambiarlo con
   fundamento.
4. Una caja cerrada no se reabre. Si hace falta efectivo, se usa o se
   abre otra sesión el mismo día.

La venta original se conserva. Un cambio sucesivo usa el valor
reconocido. Pendiente y realizado quedan separados. Aceptados y
rechazados quedan en el historial.

### Qué quedó hecho

Migraciones incorporadas: `0018` a `0023`. Las pruebas económicas
corrieron en `tienda_devoluciones_prueba`. El deslizador usa intervalos
de $100, la edición manual conserva centavos y el reparto excepcional se
sincroniza cuando cambia el importe.

Las correcciones de Codex quedaron en C-01, C-02, I-01 a I-04 y en el
cierre técnico: crédito del canje, autorización del reparto, pendiente y
realizado, centavos, rechazo sin movimiento, pruebas aisladas,
reconstrucción histórica, concurrencia de reintegros y desempate
canónico.

### Pruebas automatizadas

`npx tsc --noEmit`, `probar-devoluciones.mjs` y `probar-reparto-ui.mjs`
pasaron. Esas pruebas no reemplazan las pruebas físicas de mañana.

### Revisión física del propietario

En el Samsung S26 Ultra confirmó el deslizador, los pasos de $100, la
edición manual y la actualización del otro medio. Observó que el
deslizador resulta algo sensible en un gesto táctil rápido. Esa mejora
queda para la próxima jornada y no se hace en este cierre.

### Laboratorio al cierre

Lectura del 29/12/2026, sin modificar filas:

- 7 ventas
- 67 piezas
- unidad 1071 `en_stock`
- 2 cajas principales activas, Tienda Alfa y Tienda Beta
- 10 unidades Top chocolate, talle S, códigos 1081 a 1090, en stock
- 29 fotografías, las 29 con objeto en Storage
- 9 activos de Forma y 9 revisiones
- 1 vidriera, la de Tienda Alfa, activa; WhatsApp guardado con país `AR`
- 0 operaciones de devolución, 0 devoluciones y 0 reintegros
- migraciones `0001` a `0023`

La sesión abierta sigue siendo la de Tienda Alfa, Caja principal, con
efectivo inicial $ 10.000. No se cerró ni se reescribió.

### Limitación histórica

Un canje anterior solo se reconstruye si la evidencia cierra. Un neto
legado en cero puede ocultar una pérdida de crédito. Hay que
conciliarlo antes de producción.

### Pendiente

Para el 30/12/2026: reanudar el laboratorio, mejorar la sensibilidad
táctil del deslizador sin cambiar intervalos ni reglas, y ejecutar el
protocolo de `DEVOLUCIONES.md` con datos `Prueba física 30/12`. Esas
pruebas no se hicieron hoy.

La siguiente implementación prevista es la Fase 5 original, Reportes y
tablero comercial. No iniciarla sin autorización.

Siguen pendientes la impresión física, la calibración y las hojas ya
empezadas.

### Cómo reanudar el 30/12/2026

No restaurar el respaldo encima de los volúmenes. No ejecutar semillas,
`restaurar-datos.ps1`, `supabase db reset` ni `seguridad.spec.ts`.

Con Docker Desktop en marcha, desde `D:\Proyectos\Tienda-Stock-wt-02a6`:

```powershell
powershell -File scripts\laboratorio\iniciar.ps1
powershell -File scripts\laboratorio\estado.ps1
powershell -File scripts\laboratorio\iniciar-forma.ps1
powershell -File scripts\laboratorio\iniciar-asistente.ps1
powershell -File scripts\laboratorio\estado-asistente.ps1
powershell -File scripts\laboratorio\iniciar-app.ps1
```

La API tiene que responder en `http://127.0.0.1:54741`. Forma escucha en
`127.0.0.1:18766` y el asistente en `127.0.0.1:18768`. Next.js queda en
`http://127.0.0.1:3000`. El túnel lo reabre Codex.

El respaldo de este cierre se crea después del commit documental, en
`D:\Proyectos_respaldos\Tienda-Stock\`, con la fecha 2026-12-29 y la hora
real. Los respaldos anteriores no se pisan.
