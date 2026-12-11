# Cómo seguir con el proyecto

Guía para retomar el trabajo sin perder el hilo. El detalle de etapas y decisiones está en `PLAN.md`.

## Dónde quedamos (2026-12-10)

- Etapas 1, 2 y 3: hechas (frontend, editor CodeMirror, colaboración en tiempo real).
- Etapa 4 (guardar documentos): en curso.
  - [x] 4.1 PostgreSQL 19 instalado, usuario `editor_app` y base `editor` creados.
  - [x] 4.2 Python 3.14 + FastAPI 0.167.0 en `api/`, con `GET /health` funcionando.
  - [x] 4.3 FastAPI conectado a PostgreSQL (`config.py`, `database.py`) y tabla `documents` creada.
  - [x] 4.4 Endpoints `GET` y `PUT /documents/{name}` (bytes crudos, upsert).
  - [ ] **4.5 (siguiente):** conectar Hocuspocus (`sync/`) con la API usando `@hocuspocus/extension-database`, con clave secreta compartida.
  - [ ] 4.6 Prueba completa: cerrar todo, reiniciar y ver que el texto vuelve.
  - [ ] 4.7 Revisión, `.env.example`, notas y commit.

## Cómo va a funcionar el guardado

```
Navegador ──WebSocket──► Hocuspocus (sync/) ──HTTP──► FastAPI (api/) ──SQL──► PostgreSQL
```

- Al abrir un documento, Hocuspocus llama a `fetch` → la API lo busca en PostgreSQL.
- Mientras se edita, Hocuspocus llama a `store` (cada 2 s sin cambios, máximo 10 s) → la API lo guarda.
- Se guarda el estado binario de Yjs (`bytea`), no el texto plano.

## Cómo levantar todo

Cada uno en su propia terminal (PowerShell):

| Qué | Comando | Dirección |
|---|---|---|
| PostgreSQL | Arranca solo con Windows (servicio `postgresql-x64-19`) | `localhost:5432` |
| API | `cd api` → `.\.venv\Scripts\Activate.ps1` → `fastapi dev main.py` | http://127.0.0.1:8000 (docs en `/docs`) |
| Sync | `cd sync` → `node index.js` | ws://127.0.0.1:1234 |
| Frontend | `cd frontend` → `npm run dev` | http://localhost:3000 |

Probar la base de datos: `psql -U editor_app -d editor -h localhost` (salir con `\q`).

## Si clonás el repo en otra máquina

`.venv` y `node_modules` no se suben a GitHub; hay que regenerarlos:

```powershell
cd api;      py -3.14 -m venv .venv; .\.venv\Scripts\Activate.ps1; pip install -r requirements.txt
cd ..\sync;  npm install
cd ..\frontend; npm install
```

PostgreSQL hay que instalarlo y crear el usuario y la base de nuevo (ver paso 4.1 en `PLAN.md`).

## Problemas que ya resolvimos

- `psql: command not found`: la terminal no tomó el `Path` nuevo. Cerrar **todas** las ventanas de VS Code y abrir una terminal nueva.
- Usar PowerShell (no Git Bash) para `psql`: en Git Bash se traba al pedir contraseña (o usar `winpty psql`).
- `Activate.ps1` bloqueado: correr una vez `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

## Para retomar con Claude

Decile: "Leé `CONTINUAR.md` y `PLAN.md` y seguimos con el paso siguiente".
Claude escribe el código y corre las pruebas, explicando todo. `APRENDIZAJE.md` (solo local) tiene los conceptos para estudiar.

Las contraseñas de `postgres` y `editor_app` **no** están en el repo. La de `editor_app` va en `api/.env` (ya creado, ignorado por Git); la plantilla sin contraseña es `api/.env.example`.
