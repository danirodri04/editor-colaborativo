# Cómo seguir con el proyecto

Guía para retomar el trabajo sin perder el hilo. El detalle de etapas y decisiones está en `PLAN.md`.

## Dónde quedamos (2026-12-10)

- Etapas 1, 2 y 3: hechas (frontend, editor CodeMirror, colaboración en tiempo real).
- Etapa 4 (guardar documentos): en curso.
  - [x] 4.1 PostgreSQL 19 instalado, usuario `editor_app` y base `editor` creados.
  - [x] 4.2 Python 3.14 + FastAPI 0.167.0 en `api/`, con `GET /health` funcionando.
  - [x] 4.3 FastAPI conectado a PostgreSQL (`config.py`, `database.py`) y tabla `documents` creada.
  - [x] 4.4 Endpoints `GET` y `PUT /documents/{name}` (bytes crudos, upsert).
  - [x] 4.5 Hocuspocus (`sync/`) conectado a la API con `@hocuspocus/extension-database` y clave secreta compartida.
  - [x] 4.6 Prueba completa en el navegador: el texto sobrevive a cerrar pestañas y reiniciar servidores.
  - [x] 4.7 Revisión (ruff, ESLint, sync solo en `127.0.0.1`) y push.
- **Etapa 4 terminada.**
- Etapa 5 (en curso), pasos en `PLAN.md`. 5.1 salas con links y 5.2 nombre y color por usuario: hechos. Paso actual: **5.3 interfaz con shadcn/ui** (código listo; falta la revisión visual).
- Para agregar componentes de shadcn: `cd frontend` → `npx shadcn@4.24.1 add <componente>` (van a `frontend/components/ui/`).
- Para abrir un documento: http://localhost:3000 → "Crear documento nuevo" → compartir el link `/doc/...`.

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

Revisar el código de la API (entorno activo, dentro de `api/`): `ruff check .` y `ruff format --check .`

Probar la base de datos: `psql -U editor_app -d editor -h localhost` (salir con `\q`).

## Si clonás el repo en otra máquina

`.venv` y `node_modules` no se suben a GitHub; hay que regenerarlos:

```powershell
cd api;      py -3.14 -m venv .venv; .\.venv\Scripts\Activate.ps1; pip install -r requirements-dev.txt
cd ..\sync;  npm install
cd ..\frontend; npm install
```

PostgreSQL hay que instalarlo y crear el usuario y la base de nuevo (ver paso 4.1 en `PLAN.md`).
Después copiar `api/.env.example` → `api/.env` y `sync/.env.example` → `sync/.env`, con la misma `API_SECRET` en los dos.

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
