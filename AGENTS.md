# Protocolo de trabajo — Tienda-Stock

Referencia para cualquier agente. El detalle operativo del laboratorio está en
`LABORATORIO.md`. El diario y los pendientes están en `CONTINUIDAD.md`.

## Quién hace qué

Cursor inicia, comprueba y apaga el laboratorio `tienda-stock-lab-local`,
Supabase local, Docker de este proyecto y Next.js. También hace el desarrollo
comercial, las migraciones, las pruebas, Git, GitHub y los respaldos. El
propietario no tiene que ejecutar esos comandos.

Codex se ocupa de Cloudflare, túneles, acceso externo, modelos neuronales,
procesamiento de imágenes, auditorías especializadas y prototipos
experimentales. No edita a la vez los mismos archivos que Cursor.

Otro agente puede revisar arquitectura, seguridad, rendimiento o diseño cuando
se lo pida. No repite un trabajo en curso ni modifica el repositorio al mismo
tiempo que otro agente.

El propietario define necesidades, aprueba funciones, evalúa el diseño y hace
las pruebas físicas. Su intervención hace falta para permisos, autenticación o
un cambio que requiera autorización.

## Límites

- No fusionar ramas ni modificar `main` sin autorización.
- No cambiar puertos, Windows, políticas de seguridad ni proyectos ajenos sin
  autorización. Si se cambian puertos, hay que verificar también las
  protecciones del firewall antes de habilitar el túnel.
- Las credenciales de prueba se consultan localmente en `app/.env.lab`. No se
  copian a documentos, commits ni al chat.
- No eliminar volúmenes ni ejecutar `supabase db reset`.
- No ejecutar scripts de seed sobre el laboratorio existente. Eso incluye
  `scripts/laboratorio/seed.mjs`, `restaurar-datos.ps1` y
  `app/tests/seguridad.spec.ts`: borran Tienda Alfa y Tienda Beta.
- No modificar producción, Supabase remoto ni Cloudflare desde Cursor.
- No iniciar una fase nueva sin autorización. Forma está en prueba en la rama
  `experimento/03a-forma-integracion`, detrás de `FORMA_EXPERIMENTAL` y solo
  para el comercio de prueba. No habilitarla en otros comercios.

## Inicio de jornada

1. Leer `CONTINUIDAD.md` y este archivo. La cuenta de Tienda Alfa es
   `elena.alfa@tienda-stock.test`. Su contraseña está en `app/.env.lab`,
   clave `LAB_PASSWORD`. No copiarla a documentos, commits ni al chat.
2. Confirmar la rama y el último commit aprobado.
3. Revisar que Git esté limpio o identificar los cambios locales.
4. Comprobar que Docker Desktop esté abierto.
5. Leer las reservas de Windows antes de publicar puertos:

```powershell
netsh interface ipv4 show excludedportrange protocol=tcp
```

6. Iniciar solo `tienda-stock-lab-local` desde
   `D:\Proyectos\Tienda-Stock-wt-02a6`.
7. Comprobar PostgreSQL, Auth, REST y Storage.
8. Reutilizar Next.js si ya es el de este worktree en el puerto 3000. Si no,
   iniciarlo una sola vez.
9. Comprobar que las ventas, la caja, las fotografías y la vidriera siguen.
10. Informar que el entorno está listo.

Si un puerto configurado cae dentro de una reserva dinámica, no reiniciar la
red de Docker ni tocar otros proyectos. Pedir autorización y mover solo los
puertos de este laboratorio.

## Puertos vigentes desde el 15/12/2026

Windows reservó 55378–55477. El bloque anterior 55440–55447 no se usa.

| Servicio | Puerto |
| --- | --- |
| API, Auth, REST y Storage | 54741 |
| PostgreSQL | 54742 |
| Studio | 54743 |
| Mailpit | 54744 |
| Analytics | 54747 |
| Base sombra | 54740 |
| Next.js | 3000, solo en 127.0.0.1 |

La URL aceptada por las comprobaciones locales es `http://127.0.0.1:54741`.
El pooler está apagado. Su puerto 54329 también está reservado.

## Cierre de jornada

Actualizar `CONTINUIDAD.md`, commitear, sincronizar la rama y respaldar cuando
haya cambios de datos. Verificar el respaldo. Registrar pendientes. Apagar
solo los servicios de Tienda-Stock cuando el propietario pida cerrar. El túnel
lo apaga Codex. No borrar volúmenes ni resetear la base.

## Eficiencia

No repetir una prueba ya aprobada si el cambio no la afecta. No actualizar
dependencias sin motivo. No duplicar el trabajo de otro agente. Los informes
son breves y dicen qué se comprobó.
