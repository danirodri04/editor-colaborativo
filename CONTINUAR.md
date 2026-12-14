# Cómo seguir con el proyecto

Guía para retomar el trabajo sin perder el hilo. El detalle de etapas y decisiones está en `PLAN.md`.

## Proyecto terminado (2026-12-14)

El proyecto está **terminado como portfolio**. El resumen de lo hecho, lo que quedó en la rama `empresa` y las mejoras posibles (sin implementar) están en `PLAN.md`, sección "Proyecto terminado". Para prepararte para entrevistas: `ENTREVISTAS.md` y `APRENDIZAJE.md` (solo locales, no se suben).

Para mostrarlo: `docker compose up -d --build` (ver README) o las tres terminales de desarrollo (abajo).

## Dónde quedamos (2026-12-14)

- Etapas 1 a 5: hechas y subidas a GitHub. El proyecto **no** se publica en internet: corre en local.
- La versión para empresas (etapa 7) se abandonó: está completa en la rama `empresa` (en GitHub). `main` volvió al modo de siempre (GitHub + invitados) con dos cosas traídas de esa etapa:
  - Abrir un link nunca crea un documento: se crean solo con "Crear documento nuevo". Un link que no existe muestra "No encontramos este documento".
  - Docker Compose para levantar todo con un solo comando (ver abajo).
- La base de desarrollo conserva las tablas y columnas de empresas (ahora opcionales), así que la rama `empresa` todavía puede usarla. Backup previo al cambio: `backups/editor-antes-de-volver-a-portfolio-2026-12-14.dump` (no se sube a Git).
- **Proyecto cerrado como portfolio (etapa 6, 2026-12-14):** GitHub Actions corre todas las pruebas en cada push (ícono en el README), el README final tiene GIF, capturas y Docker en un comando, y se probó desde un clon limpio.
- Si una corrida de CI falla: GitHub → pestaña Actions → la corrida en rojo → el trabajo y el paso que fallaron. Para reproducir el trabajo de la API con una base vacía: un `postgres:19` descartable en Docker y `pytest` con su `DATABASE_URL` (ver el registro de decisiones del 2026-12-14).
- Descripción y topics del repo actualizados (sin "en desarrollo"; con `docker` y `github-actions`).
- Para agregar componentes de shadcn: `cd frontend` → `npx shadcn@4.24.1 add <componente>` (van a `frontend/components/ui/`).
- Para abrir un documento: http://localhost:3000 → "Crear documento nuevo" → compartir el link `/doc/...`.

## Levantar todo con Docker (opcional)

Alternativa a las tres terminales de desarrollo. Usa su propia base (arranca vacía), no la de PostgreSQL instalada en Windows.

1. Abrir Docker Desktop. Si la terminal no encuentra `docker`, abrir una nueva (está en la carpeta de Docker Desktop, `...\DockerDesktop\resources\bin`).
2. Crear el `.env` de la raíz con dos claves al azar (el comando para Git Bash y el de PowerShell están en el README), o copiar `.env.example` y completarlo a mano. `GITHUB_CLIENT_ID` y `GITHUB_CLIENT_SECRET` son opcionales (sin ellos, solo invitados).
3. Con los servidores de desarrollo apagados (usan los mismos puertos): `docker compose up -d --build` → http://localhost:3000.
4. Apagar: `docker compose down` (los documentos quedan en el volumen). `docker compose down -v` borra también la base de Docker.

Para probarlo con los servidores de desarrollo prendidos: poner `FRONTEND_PORT=3100` y `SYNC_PORT=1334` en el `.env` (el login con GitHub solo funciona en 3000).

## Volver a la versión para empresas (si algún día hace falta)

`git switch empresa`. Esa rama tiene su propio `PLAN.md`, `CONTINUAR.md` y `docs/instalacion.md`. Al arrancar, su API vuelve a completar y exigir `organization_id`. Después, para volver a `main`, hay que repetir el cambio de compatibilidad anotado en el registro de decisiones de `PLAN.md` (2026-12-14).

## Cómo funciona el login (5.4)

```
Navegador ─► Next (/api/auth/*) ─► API (/auth/*) ─► GitHub (OAuth + PKCE)
```

- "Ingresar con GitHub" → la API manda a GitHub → GitHub vuelve a `/api/auth/github/callback` → la API crea la sesión (cookie `HttpOnly`) → volvés a la página donde estabas.
- Sin login se edita igual, como invitado (nombre de animal).
- Necesita una OAuth App de GitHub (Settings → Developer settings → OAuth Apps) con callback `http://localhost:3000/api/auth/github/callback`, y `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` en `api/.env` (ver `api/.env.example`).
- Si se cambia `api/.env`, reiniciar la API (no lo detecta sola).

## Cómo entra alguien al sync (5.5)

```
Navegador ─► Next (/api/auth/ws-token?doc=...) ─► API: JWT de 1 minuto para ese documento
Navegador ──WebSocket + token──► Hocuspocus: verifica firma, emisor, audiencia, vencimiento y documento
```

- Usuario con sesión o invitado: los dos reciben token (el invitado sigue editando).
- Si el token no sirve, la barra muestra "Sin permiso" y se reintenta a los 2, 5 y 10 s.

- Para ver "Sin permiso" en el navegador: con el documento abierto, apagar la API (`Ctrl+C`) y recargar la página.
  Al prender la API, en unos segundos pasa a "Guardado" (recargá para volver a ver tu sesión en la barra).
  Otra forma, sin apagar nada: DevTools → Red (Network) → clic derecho en el pedido `ws-token` → "Bloquear URL de solicitud" → recargar (no probado todavía; es la misma falla: no llega el token).
- Para ver "Sin conexión": apagar el sync (`Ctrl+C`); se puede seguir escribiendo y los cambios se envían al prenderlo.
- Para probar como invitado: una ventana de incógnito (no tiene tu cookie de sesión).

## Historial (5.6)

- Versión automática al guardar (como mucho cada 10 minutos) y botón "Guardar versión ahora" (solo con sesión).
- Se guardan las últimas 50 por documento (tabla `document_versions`).
- "Restaurar" guarda antes una copia ("Antes de restaurar") y aplica la versión como un cambio más: se deshace con Ctrl+Z.

## Cómo funciona el guardado

```
Navegador ──WebSocket──► Hocuspocus (sync/) ──HTTP──► FastAPI (api/) ──SQL──► PostgreSQL
```

- Al abrir un documento, Hocuspocus llama a `fetch` → la API lo busca en PostgreSQL.
- Mientras se edita, Hocuspocus llama a `store` (cada 2 s sin cambios, máximo 10 s) → la API lo guarda.
- Se guarda el estado binario de Yjs (`bytea`), no el texto plano.

## Cómo levantar todo

Cada uno en su propia terminal (PowerShell). **Orden: primero la API, después el sync.**

| Qué | Comando | Dirección |
|---|---|---|
| PostgreSQL | Arranca solo con Windows (servicio `postgresql-x64-19`) | `localhost:5432` |
| API | `cd api` → `.\.venv\Scripts\Activate.ps1` → `fastapi dev main.py` | http://127.0.0.1:8000 (docs en `/docs`) |
| Sync | `cd sync` → `npm start` (no `node index.js`: no leería `.env`) | ws://127.0.0.1:1234 |
| Frontend | `cd frontend` → `npm run dev` | http://localhost:3000 |

Revisar el código de la API (entorno activo, dentro de `api/`): `ruff check .`, `ruff format --check .` y `pytest` (las pruebas usan la base de desarrollo, pero solo crean y borran usuarios de prueba con `github_id` negativo y versiones de documentos `pytest-...`).
Revisar el sync: `cd sync` → `npm test`.
Revisar el frontend: `cd frontend` → `npx next typegen`, `npx tsc --noEmit` y `npm run lint` (y `npm run build`).
Lo mismo corre GitHub Actions en cada push (`.github/workflows/ci.yml`).
Probar la versión de producción (encabezados de seguridad sin `unsafe-eval`): `cd frontend` → `npx next build` → `npx next start -p 3100` (otro puerto, así no choca con `npm run dev`).

Probar la base de datos: `psql -U editor_app -d editor -h localhost` (salir con `\q`).

## Si clonás el repo en otra máquina

`.venv` y `node_modules` no se suben a GitHub; hay que regenerarlos:

```powershell
cd api;      py -3.14 -m venv .venv; .\.venv\Scripts\Activate.ps1; pip install -r requirements-dev.txt
cd ..\sync;  npm install
cd ..\frontend; npm install
```

PostgreSQL hay que instalarlo y crear el usuario y la base de nuevo (ver paso 4.1 en `PLAN.md`).
Después copiar `api/.env.example` → `api/.env` y `sync/.env.example` → `sync/.env`, con la misma `API_SECRET` en los dos, y crear una OAuth App de GitHub para el login (ver arriba).

## Problemas que ya resolvimos

- `psql: command not found`: la terminal no tomó el `Path` nuevo. Cerrar **todas** las ventanas de VS Code y abrir una terminal nueva.
- Usar PowerShell (no Git Bash) para `psql`: en Git Bash se traba al pedir contraseña (o usar `winpty psql`).
- `EADDRINUSE ... 1234` (o 8000): ya hay otro servidor usando ese puerto (por ejemplo uno viejo en otra terminal). Cerrarlo con `Ctrl+C` en su terminal.
- `Activate.ps1` bloqueado: correr una vez `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- La API no toma rutas nuevas: `fastapi dev` a veces no recarga; cortarla con `Ctrl+C` y volver a levantarla.
- Convertir documentos viejos (CodeMirror → Tiptap): `cd sync` → `npm run convert` (prueba sin cambios); `npm run convert -- --apply` solo con el sync apagado (hace copia en `sync/backups/`).

## Para retomar con Claude

Si algún día se retoma (por ejemplo, para una de las mejoras de `PLAN.md`), decile: "Leé `CONTINUAR.md` y `PLAN.md` y seguimos con [la mejora]".
Claude escribe el código y corre las pruebas, explicando todo. `APRENDIZAJE.md` (solo local) tiene los conceptos para estudiar.

Las contraseñas de `postgres` y `editor_app` **no** están en el repo. La de `editor_app` va en `api/.env` (ya creado, ignorado por Git); la plantilla sin contraseña es `api/.env.example`.
La clave `API_SECRET` está en `api/.env` y `sync/.env` (también ignorados).
