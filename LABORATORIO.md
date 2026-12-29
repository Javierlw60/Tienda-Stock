# Laboratorio local de Tienda-Stock

Entorno exclusivo de esta aplicación. No está vinculado a Supabase remoto y no
comparte base, red ni volúmenes con los otros laboratorios de la computadora.
No contiene claves.

## Herramientas

Se reutilizaron Docker Desktop y Node, ya instalados. No se instaló ningún CLI
global.

| Herramienta | Versión | Uso |
| --- | --- | --- |
| Docker Engine | 29.9.3 | Contenedores del laboratorio |
| Docker Compose | v5.7.0 | Lo usa el CLI de Supabase |
| Node.js | 24.18.0 | Aplicación, seed y pruebas |
| npm | 11.16.0 | Dependencias locales |
| Supabase CLI | 3.4.0 | Dependencia de desarrollo de `app/` |
| Playwright | 1.65.1 | Pruebas de navegador y de seguridad |
| PostgreSQL | 17.12 | Motor del laboratorio |
| Mailpit | imagen del CLI | Correo local, puerto 54744 |

Python 3.12 y WSL2 Ubuntu están en la máquina y no hicieron falta. `psql` no
está en el PATH: las consultas se hacen con `docker exec` sobre el contenedor
de este laboratorio. El CLI de Supabase no estaba instalado de forma global.

## Arquitectura

El identificador es `tienda-stock-lab-local`. La configuración está en
`app/supabase/config.jsonc`. El CLI levanta Kong, Auth, PostgREST, Realtime,
Storage, Studio, Mailpit, Analytics y PostgreSQL. Las funciones de borde
quedaron apagadas porque esta aplicación no las usa.

```
Navegador → http://127.0.0.1:3000  Next.js
Next.js y Playwright → http://127.0.0.1:54741  Kong
Kong → Auth, REST, Realtime, Storage
Studio → http://127.0.0.1:54743
Mailpit → http://127.0.0.1:54744
Postgres → 127.0.0.1:54742, dentro de Docker
```

`supabase start` aplica `app/supabase/migrations/0001_init.sql` la primera vez.
Ese archivo no se modificó. No hay `supabase link` ni sincronización con
producción.

## Puertos

Se eligieron después de ver los puertos ocupados por otros proyectos. No se
usan 54321–54327 ni 55424–55432. El 15/12/2026 Windows reservó el rango
55378–55477 y bloqueó el bloque anterior 55440–55447. Los servicios de este
laboratorio pasaron a 54740–54747. El pooler sigue apagado; su puerto 54329
también está dentro de una reserva de Windows y no hay que activarlo así.

| Servicio | Puerto | Publicación Docker |
| --- | --- | --- |
| API, Auth, REST, Realtime y Storage | 54741 | `0.0.0.0` y `::` |
| PostgreSQL | 54742 | `0.0.0.0` y `::` |
| Supabase Studio | 54743 | `0.0.0.0` y `::` |
| Mailpit | 54744 | `0.0.0.0` y `::` |
| Analytics | 54747 | `0.0.0.0` y `::` |
| Base sombra, solo si se pide un diff | 54740 | no queda escuchando |
| Next.js | 3000 | `127.0.0.1` |
| Forma integrado | 18766 | `127.0.0.1` |
| Asistente experimental | 18768 | `127.0.0.1` |

El CLI 3.4.0 no ofrece una opción para publicar los contenedores solo en
`127.0.0.1`. Los otros laboratorios de esta máquina tienen la misma
publicación. El cortafuegos de Windows sigue aplicando a las conexiones que
lleguen desde la red. Los scripts rechazan cualquier URL que no sea exactamente
`http://127.0.0.1:54741`, y también rechazan `supabase.co` y los puertos de los
otros laboratorios.

El colector de logs `vector` entraba en bucle de reinicio. No forma parte de
los servicios pedidos. Quedó detenido, sin borrar datos. `iniciar.ps1` lo
excluye con `-x vector`.

## Comandos

Desde cualquier directorio, con PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File D:\Proyectos\Tienda-Stock-wt-02a6\scripts\laboratorio\iniciar.ps1
powershell -ExecutionPolicy Bypass -File D:\Proyectos\Tienda-Stock-wt-02a6\scripts\laboratorio\estado.ps1
powershell -ExecutionPolicy Bypass -File D:\Proyectos\Tienda-Stock-wt-02a6\scripts\laboratorio\iniciar-forma.ps1
powershell -ExecutionPolicy Bypass -File D:\Proyectos\Tienda-Stock-wt-02a6\scripts\laboratorio\iniciar-asistente.ps1
powershell -ExecutionPolicy Bypass -File D:\Proyectos\Tienda-Stock-wt-02a6\scripts\laboratorio\estado-asistente.ps1
powershell -ExecutionPolicy Bypass -File D:\Proyectos\Tienda-Stock-wt-02a6\scripts\laboratorio\iniciar-app.ps1
powershell -ExecutionPolicy Bypass -File D:\Proyectos\Tienda-Stock-wt-02a6\scripts\laboratorio\probar.ps1
powershell -ExecutionPolicy Bypass -File D:\Proyectos\Tienda-Stock-wt-02a6\scripts\laboratorio\detener-asistente.ps1
powershell -ExecutionPolicy Bypass -File D:\Proyectos\Tienda-Stock-wt-02a6\scripts\laboratorio\detener-forma.ps1
powershell -ExecutionPolicy Bypass -File D:\Proyectos\Tienda-Stock-wt-02a6\scripts\laboratorio\detener.ps1
```

Cursor ejecuta estos comandos. Antes de `iniciar.ps1` hay que leer las
reservas dinámicas de Windows, como indica `AGENTS.md`. `restaurar-datos.ps1`
no forma parte del arranque: llama a `seed.mjs` y borra las tiendas de prueba.
Tampoco hay que correr `app/tests/seguridad.spec.ts` contra este laboratorio.

`iniciar.ps1` levanta los contenedores y escribe `app/.env.lab`. No borra
volúmenes ni recarga los datos. `detener.ps1` ejecuta `supabase stop` sin
`--no-backup` y sin eliminar volúmenes. La restauración de las tiendas
ficticias es un comando aparte.

Dentro de `app/`, los scripts npm equivalentes son `lab:entorno`, `lab:seed`,
`lab:esquema`, `test:e2e`, `test:funcional` y `test:seguridad`.

## Persistencia

Los datos sobreviven a `iniciar` y `detener` en estos volúmenes:

- `supabase_db_tienda-stock-lab-local`
- `supabase_storage_tienda-stock-lab-local`

Para volver a las dos tiendas ficticias hay que ejecutar
`restaurar-datos.ps1`. Ese comando borra únicamente cuentas y tiendas del
dominio `tienda-stock.test`, y después las vuelve a crear. No toca otras bases.

## Entornos

`app/.env.local` se dejó como estaba y sigue ignorado por Git. Su copia externa
tampoco se tocó. El laboratorio usa `app/.env.lab`, también ignorado.

`iniciar-app.ps1` lee `.env.lab`, comprueba que la URL sea
`http://127.0.0.1:54741` y solo entonces arranca Next.js con esas variables en
el proceso. Si la variable ya existe, Next no la reemplaza con `.env.local`.
Antes de las pruebas se comprobó el bundle de `/login`: contiene el laboratorio
y no contiene el host de `.env.local`.

Playwright hace la misma comprobación al cargar `playwright.config.ts` y, en el
navegador, corta cualquier solicitud hacia `supabase.co` o hacia los puertos
54321, 54322, 55431 y 55432.

## Datos de prueba

Dominio ficticio: `tienda-stock.test`. La contraseña de las cuentas de prueba
se consulta en `app/.env.lab`, en la clave `LAB_PASSWORD`. Ese archivo está
ignorado por Git. `scripts/laboratorio/seed.mjs` la lee de ahí y no debe
ejecutarse en este laboratorio: borra Tienda Alfa y Tienda Beta.

| Tienda | Dueño | Empleados | Datos |
| --- | --- | --- | --- |
| Tienda Alfa | Elena Alfa, `elena.alfa@tienda-stock.test` | Nora Alfa y Luis Alfa | Av. Ficticia 100, CUIT `00-00000001-0`, monotributo, coeficiente 100 |
| Tienda Beta | Bruno Beta, `bruno.beta@tienda-stock.test` | Mara Beta y Teo Beta | Calle Inventada 200, CUIT `00-00000002-0`, responsable inscripto, coeficiente 120 |

Prendas de Alfa, códigos propios: 1000 Remera básica negra M, 1001 Pantalón
azul 42, 1002 Campera verde L. Prendas de Beta: 1000 Vestido rojo S, 1001
Camisa blanca M, 1002 Pollera negra 38. El trigger calcula `precio_venta`; no
se importa ninguna tienda real.

La prueba de registro crea además una tienda llamada `Tienda Registro Lab`.
`restaurar-datos.ps1` la retira porque su correo también es
`@tienda-stock.test`.

## Esquema aplicado

`0001_init.sql` se aplicó sin cambios sobre PostgreSQL 17.12. El comentario del
archivo pide 15 o superior, y esta versión lo ejecuta.

- Diez tablas de negocio, todas con RLS activo.
- Relaciones por `tenant_id` y las claves foráneas previstas, incluida
  `users.id` hacia `auth.users`.
- Funciones `current_tenant`, `current_rol`, `set_codigo_pieza`,
  `calc_precio_venta`, `marcar_pieza_vendida` y `aplicar_devolucion`, todas
  `SECURITY DEFINER`.
- Triggers de código, precio, venta y devolución. El listado de
  `information_schema` muestra dos filas para el trigger de precio porque
  cubre inserción y actualización; hay un solo trigger.
- Índices de piezas, ventas y el único `(tenant_id, codigo)`.
- Doce políticas. Las `FOR ALL` siguen siendo las de C1, C2 y A6. No se
  corrigieron.
- `auth.users` existe y el inicio de sesión real emite un JWT. `current_tenant()`
  resuelve el tenant de ese usuario. Las pruebas de aislamiento lo confirman.

La migración no tiene sentencias `GRANT`. Con
`api.auto_expose_new_tables = true`, el mismo criterio que la nube usa por
defecto, `anon`, `authenticated` y `service_role` recibieron todos los
privilegios de tabla, incluidos `TRUNCATE`, `TRIGGER` y `REFERENCES`. PostgREST
no expone `TRUNCATE`. RLS sí filtra las filas de `SELECT`, `INSERT`, `UPDATE` y
`DELETE`. Es una diferencia respecto de un grant mínimo y queda documentada,
sin parche.

`0005_inventario.sql` y `0006_proteger_pieza.sql` agregan modelos, variantes,
fotos, movimientos e ingresos. El bucket privado `prendas` guarda solo WebP
optimizados y exige que la carpeta sea la tienda de la sesión.

## Resultados funcionales

Playwright 1.65.1, Chromium, contra `http://127.0.0.1:3000` y el laboratorio.
Las nueve pruebas funcionales pasan.

| Prueba | Resultado |
| --- | --- |
| Landing pública | Pasa |
| Registro de una tienda ficticia | Pasa. La pantalla dice que ya se puede iniciar sesión |
| Login de Elena Alfa | Pasa y abre el dashboard |
| `/app` y `/onboarding` sin sesión | Pasan: redirigen a `/login` |
| Onboarding de Tienda Alfa | Pasa y los datos siguen después de recargar |
| Dashboard recuperado | Pasa y sigue después de recargar |
| Empleados de Alfa | Pasa. Se ven Nora y Luis, no los de Beta |
| Dos sesiones simultáneas | Pasa. Cada dueño ve solo su tienda |
| Stock | La pantalla sigue en «Módulo en construcción». Las prendas se verificaron en la base y en la prueba de lectura |

No se cambió ninguna pantalla para conseguir estos resultados.

## Resultados de seguridad

Cada hallazgo se ejecutó con el JWT real del usuario de prueba, se comprobó el
efecto y después se restauraron las tiendas ficticias. No se apuntó a
producción.

| Prueba | Resultado | Lectura |
| --- | --- | --- |
| C1, Nora cambia su rol a dueño | La actualización se acepta | Vulnerabilidad conocida, reproducida |
| C2, Elena elimina Tienda Alfa | La tienda desaparece | Vulnerabilidad conocida, reproducida |
| C3, Nora vende la prenda 1000 de Beta | Esa prenda queda `vendido` | Vulnerabilidad conocida, reproducida |
| A6, Luis cambia el CUIT de Alfa | El CUIT cambia | Vulnerabilidad conocida, reproducida |
| Lectura cruzada | Nora solo ve las tres prendas y la tienda de Alfa | El aislamiento de lectura se mantiene |

Otras cuatro pruebas describen el comportamiento corregido y están marcadas con
`test.fail`. Hoy fallan porque las vulnerabilidades siguen abiertas. Cuando la
Implementación 03 las cierre, esas cuatro dejarán de fallar y habrá que quitar
`test.fail`. La suite completa terminó con código 0: 14 comprobaciones verdes y
4 fallos esperados.

No hubo errores de infraestructura en esta corrida. Un fallo de login o de
conexión haría fallar las pruebas de reproducción, que no están marcadas como
fallo esperado.

## Capturas

Quedaron en `evidencias/laboratorio/capturas/`, carpeta ignorada por Git:

- `landing.png`
- `login.png`
- `registro.png`
- `onboarding.png`
- `dashboard.png`, con Tienda Alfa y Elena Alfa
- `empleados.png`
- `studio.png`, Studio conectado a `http://127.0.0.1:54741`
- `correo.png`, Mailpit con un correo local de recuperación de contraseña

Ese correo se generó solo para comprobar Mailpit. No se abrió el enlace y la
contraseña ficticia no cambió. El registro de la aplicación sigue sin enviar
correo: usa `email_confirm: true`.

## Validaciones

- `npx tsc --noEmit`: pasa.
- `npx eslint .`: pasa.
- `npm run build`: pasa en una copia temporal, con la URL del laboratorio y
  sin el `.env.local` real. Compila, verifica tipos y genera 18 páginas.
- Los servicios pedidos responden: API `200` en `/auth/v1/health`, Studio
  abierto, Mailpit abierto y Next en `http://127.0.0.1:3000`.
- El bundle del navegador no incluye el host de `.env.local`.

## Problemas pendientes

- C1, C2, C3 y A6 siguen abiertos a propósito.
- A1, el alta no es transaccional. A2, el correo de confirmación real no se
  envía. A4, no hay cierre de sesión. A5, el menú no distingue roles.
- La pantalla de stock no muestra las prendas.
- Docker publica los puertos del laboratorio en todas las interfaces. El CLI no
  permite fijar `127.0.0.1`.
- `vector` no queda sano. Está excluido.
- M1 a M4 y B1 siguen como en la consolidación.

## Estado al cierre del 29/12/2026

Lectura sin modificar datos: 7 ventas, 67 piezas, unidad 1071 en stock,
dos cajas principales activas, diez Top chocolate talle S con códigos
1081 a 1090, 29 fotografías con objeto en Storage, 9 activos y 9
revisiones de Forma, una vidriera activa y ninguna plantilla de etiqueta
guardada. Hay 0 operaciones de devolución. Las migraciones aplicadas van
de `0001` a `0023`. El WhatsApp comercial no se copia en este documento.
La sesión abierta sigue siendo la de Tienda Alfa, con efectivo inicial
10000.

## Recuperación

Orden del 30/12/2026, con Docker Desktop en marcha y sin restaurar datos:

1. `iniciar.ps1` si los contenedores están detenidos. Conserva los volúmenes.
2. `estado.ps1`. La API tiene que responder en `http://127.0.0.1:54741`.
3. `iniciar-forma.ps1`. Forma queda en `127.0.0.1:18766`.
4. `iniciar-asistente.ps1`. El puerto `127.0.0.1:18768` se abre después
   del calentamiento. `estado-asistente.ps1` tiene que informar disponible.
5. `iniciar-app.ps1`. Next.js queda en `http://127.0.0.1:3000` y lee las
   variables de Forma y del asistente.
6. Comprobar `http://127.0.0.1:18766/estado`, `http://127.0.0.1:18768/estado`
   y `http://127.0.0.1:3000`.
7. No ejecutar `restaurar-datos.ps1`, semillas ni `seguridad.spec.ts`
   contra este laboratorio. Esos comandos borran las tiendas de prueba.
8. Si el volumen se pierde, recién entonces `iniciar.ps1` vuelve a crear
   la base. La recuperación de ese caso usa el respaldo privado, no una
   semilla improvisada.
9. No usar `supabase db reset`, `supabase stop --no-backup` ni borrar
   volúmenes salvo una decisión explícita.
10. El asistente se apaga con `detener-asistente.ps1` y Forma con
    `detener-forma.ps1`, después de confirmar la identidad del proceso.
    El detalle del asistente está en `ASISTENTE.md`. El túnel lo reabre
    Codex.
