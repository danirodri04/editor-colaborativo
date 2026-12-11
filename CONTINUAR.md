# Cómo seguir con el proyecto

Guía para retomar el trabajo sin perder el hilo. El detalle de etapas y decisiones está en `PLAN.md`.

## Dónde quedamos (2026-12-11)

- Etapas 1 a 4: hechas (frontend, editor, colaboración en tiempo real, guardado en PostgreSQL).
- Etapa 5 (en curso). Orden acordado: 5.4.6 → 5.9 → 5.8 → 5.5 → 5.6 → 5.7 (detalle en `PLAN.md`).
  - [x] 5.1 Salas con links · [x] 5.2 Nombre y color · [x] 5.3 Interfaz shadcn/ui · [x] 5.4 Login con GitHub.
  - Siguiente: 5.9 estado de la conexión; después 5.8 editor con Tiptap.
- Para agregar componentes de shadcn: `cd frontend` → `npx shadcn@4.24.1 add <componente>` (van a `frontend/components/ui/`).
- Para abrir un documento: http://localhost:3000 → "Crear documento nuevo" → compartir el link `/doc/...`.

## Cómo funciona el login (5.4)

```
Navegador ─► Next (/api/auth/*) ─► API (/auth/*) ─► GitHub (OAuth + PKCE)
```

- "Ingresar con GitHub" → la API manda a GitHub → GitHub vuelve a `/api/auth/github/callback` → la API crea la sesión (cookie `HttpOnly`) → volvés a la página donde estabas.
- Sin login se edita igual, como invitado (nombre de animal).
- Necesita una OAuth App de GitHub (Settings → Developer settings → OAuth Apps) con callback `http://localhost:3000/api/auth/github/callback`, y `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` en `api/.env` (ver `api/.env.example`).
- Si se cambia `api/.env`, reiniciar la API (no lo detecta sola).

## Cómo va a funcionar el guardado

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

Revisar el código de la API (entorno activo, dentro de `api/`): `ruff check .`, `ruff format --check .` y `pytest` (las pruebas usan la base de desarrollo, pero solo crean y borran usuarios de prueba).
Revisar el frontend: `cd frontend` → `npx tsc --noEmit` y `npm run lint`.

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

## Para retomar con Claude

Decile: "Leé `CONTINUAR.md` y `PLAN.md` y seguimos con el paso siguiente".
Claude escribe el código y corre las pruebas, explicando todo. `APRENDIZAJE.md` (solo local) tiene los conceptos para estudiar.

Las contraseñas de `postgres` y `editor_app` **no** están en el repo. La de `editor_app` va en `api/.env` (ya creado, ignorado por Git); la plantilla sin contraseña es `api/.env.example`.
La clave `API_SECRET` está en `api/.env` y `sync/.env` (también ignorados).
