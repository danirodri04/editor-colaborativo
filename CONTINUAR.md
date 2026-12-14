# Cómo seguir con el proyecto

Guía para retomar el trabajo sin perder el hilo. El detalle de etapas y decisiones está en `PLAN.md`.

## Dónde quedamos (2026-12-14)

- Etapas 1 a 5: hechas y subidas a GitHub. El proyecto **no** se publica en internet: corre en local o en un servidor propio.
- Etapa 7 (versión para empresas por VPN, unos 30 usuarios). Detalle y decisiones en `PLAN.md`.
  - [x] 7.1 Empresas: cada usuario ve y edita solo los documentos de su empresa (lo existente quedó en "Demo").
  - [x] 7.2 Login con usuario y contraseña (Argon2id, bloqueo de 15 min tras 5 intentos) con `APP_MODE=empresa`.
  - [x] 7.3 Administración: `python manage.py crear-empresa` y la pantalla `/admin`.
  - [x] 7.4 "Mis documentos" en el inicio (modo empresa), con el título de cada documento.
  - [x] 7.5 Instalación con Docker Compose (postgres, api, sync, frontend, Caddy con HTTPS interno y backups diarios). Guía: `docs/instalacion.md`.
  - En modo empresa, abrir un link nunca crea documentos: se crean solo con "Crear documento nuevo". Un documento de otra empresa muestra "No tenés acceso" y no se conecta al sync.
- Commits locales de la etapa 7 (sin subir): `e1817e4`, `90cb7a9`, `2fa09a3`, `6adacb2`, `308c808`, `46d231d`, `8caa4fd` y el del 7.5. El push lo hace el usuario.
- Docker: el comando `docker` está en `C:\Users\elpol\AppData\Local\Programs\DockerDesktop\resources\bin` (si una terminal vieja no lo encuentra, abrir una nueva).
- Para agregar componentes de shadcn: `cd frontend` → `npx shadcn@4.24.1 add <componente>` (van a `frontend/components/ui/`).
- Para abrir un documento (modo portfolio): http://localhost:3000 → "Crear documento nuevo" → compartir el link `/doc/...`.

## Probar el modo empresa (7.1 a 7.4)

1. En `api/.env` poné `APP_MODE=empresa` (sin esa línea, o con `portfolio`, todo funciona como antes).
2. Crear una empresa y su administrador (la contraseña la elegís vos; no se ve al escribirla):
   `cd api` → `.\.venv\Scripts\Activate.ps1` → `python manage.py crear-empresa "Mi Empresa" --admin ana`
3. Levantar API, sync y frontend (tabla de abajo) y entrar a http://localhost:3000 → "Ingresar".
4. Como administrador: ícono de personas en la barra → `/admin` → crear usuarios, darlos de baja o restablecer contraseñas.
5. Crear documentos y verlos en "Mis documentos". Para comprobar el aislamiento, crear otra empresa con
   `manage.py` y verificar que su usuario no ve ni puede abrir los documentos de la primera.
6. En modo empresa, una sesión de GitHub no vale: al volver al modo portfolio hay que ingresar con GitHub de nuevo.

## Probar la instalación con Docker (7.5)

Sin tocar la base de desarrollo: un proyecto de Compose aparte, con su propio `.env` de prueba.

1. Copiar `.env.example` a un archivo de prueba y completar `SITE_HOST=localhost`, `POSTGRES_PASSWORD` y `API_SECRET` (valores al azar).
2. `docker compose -p editor-prueba --env-file <archivo> up -d --build` y ver `docker compose -p editor-prueba ps`.
3. Certificado: `docker compose -p editor-prueba cp caddy:/data/caddy/pki/authorities/local/root.crt caddy-root.crt` (ver `docs/instalacion.md` para instalarlo).
4. Empresa: `docker compose -p editor-prueba exec api python manage.py crear-empresa "Prueba" --admin ana`.
5. Entrar a https://localhost. Al terminar: `docker compose -p editor-prueba down -v` (el `-v` borra los volúmenes **de ese proyecto de prueba**; nunca usarlo en el servidor real).

Los puertos 80 y 443 tienen que estar libres. El desarrollo local (`npm run dev`, `fastapi dev`) sigue igual que siempre.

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

Revisar el código de la API (entorno activo, dentro de `api/`): `ruff check .`, `ruff format --check .` y `pytest` (las pruebas usan la base de desarrollo, pero solo crean y borran datos de prueba: usuarios con `github_id` negativo o usuario `pytest-...`, y documentos, versiones y empresas `pytest-...`).
Revisar el sync: `cd sync` → `npm test`.
Revisar el frontend: `cd frontend` → `npx tsc --noEmit` y `npm run lint`.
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

Decile: "Leé `CONTINUAR.md` y `PLAN.md` y seguimos con el paso siguiente".
Claude escribe el código y corre las pruebas, explicando todo. `APRENDIZAJE.md` (solo local) tiene los conceptos para estudiar.

Las contraseñas de `postgres` y `editor_app` **no** están en el repo. La de `editor_app` va en `api/.env` (ya creado, ignorado por Git); la plantilla sin contraseña es `api/.env.example`.
La clave `API_SECRET` está en `api/.env` y `sync/.env` (también ignorados).
