# Collaborative Editor

[![CI](https://github.com/danirodri04/editor-colaborativo/actions/workflows/ci.yml/badge.svg)](https://github.com/danirodri04/editor-colaborativo/actions/workflows/ci.yml)

A real-time collaborative document editor: several people edit the same document at once, see each other's cursors live, and never get edit conflicts.

The interface is in Spanish.

**Status:** stages 1 to 5 are done (frontend, editor, real-time collaboration, persistence, interface and extras). The app is not published on the internet: it runs locally, with the development servers or with Docker Compose. A multi-company version (private server over VPN) was built and then set aside; it lives in the [`empresa`](../../tree/empresa) branch.

[Versión en español más abajo](#editor-colaborativo)

## Features

- **Real-time collaboration:** shareable links (`/doc/<id>`), live cursors with each person's name and color, and a list of who is connected. Edits merge without conflicts thanks to a CRDT (Yjs).
- **Links never create documents:** documents are created only with "Crear documento nuevo" (the server picks the id). An old or mistyped link shows "No encontramos este documento" (document not found) instead of opening an empty one.
- **GitHub login and guest mode:** sign in with GitHub (OAuth with PKCE), or keep editing as a guest with a random animal name.
- **Rich-text editor (Tiptap):** formatting toolbar with bold, italic, code, headings, lists and quotes. It is keyboard accessible, has shortcuts and works on mobile. Undo only reverts your own changes.
- **Version history:** automatic versions (at most every 10 minutes) plus a "Guardar versión ahora" (save version now) button. You get a read-only preview, and restoring saves a copy of the current state first and can be undone with Ctrl+Z. The last 50 versions per document are kept. Saving and restoring require login, while guests can browse.
- **Connection indicator:** connecting, saving, saved, offline and no-permission states. You can keep typing offline: changes are sent on reconnect, and the browser warns you before closing the tab with unsent changes.
- **Persistence in PostgreSQL:** documents are stored as binary Yjs state, so no CRDT history is lost.
- **Security:**
  - The sync server only accepts connections with a short-lived signed token (JWT, 1 minute, bound to the document).
  - Sessions are stored as hashes in HttpOnly cookies.
  - Security headers: CSP without `unsafe-eval` in production, plus `frame-ancestors 'none'`.
  - The API is shared-secret protected, so only the sync server can read or write documents.

## Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, shadcn/ui (Base UI)
- **Editor:** Tiptap 3 (ProseMirror) with the Collaboration and CollaborationCaret extensions
- **Real-time sync:** Yjs (CRDT) and a Hocuspocus 4 server (Node.js)
- **API:** FastAPI (Python 3.14), psycopg 3, PyJWT
- **Database:** PostgreSQL

## Architecture

```
Browser ──WebSocket + token──► Hocuspocus (sync/) ──HTTP + X-API-Secret──► FastAPI (api/) ──SQL──► PostgreSQL
   │                                                                          ▲
   └──── Next.js (frontend/) ── /api/auth/*, /api/history/* (same origin) ────┘
```

- The browser never writes documents to the API directly. The sync server loads and saves them.
- Next.js forwards only the login and history routes to the API, so there is no CORS and cookies stay first-party.

## Project structure

- `frontend/`: Next.js app (pages in `frontend/app`, shadcn components in `frontend/components/ui`)
- `sync/`: Hocuspocus server for real-time collaboration
- `api/`: FastAPI + PostgreSQL (documents, users, sessions, versions)

## Run it locally

### Prerequisites

- Node.js (tested with 26) and npm
- Python 3.14
- PostgreSQL (tested with 19)
- A GitHub OAuth App for login: GitHub → Settings → Developer settings → OAuth Apps, with
  - Homepage URL: `http://localhost:3000`
  - Authorization callback URL: `http://localhost:3000/api/auth/github/callback`

### 1. Database

Create a user and a database (the tables are created automatically when the API starts):

```sql
CREATE USER editor_app WITH PASSWORD 'choose-a-password';
CREATE DATABASE editor OWNER editor_app;
```

### 2. Environment files

Copy the templates and fill in the real values. The `.env` files are git-ignored and must never be committed.

- `api/.env.example` → `api/.env`: `DATABASE_URL`, `API_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` (and optionally `APP_URL`)
- `sync/.env.example` → `sync/.env`: `API_URL` and the **same** `API_SECRET` as the API

Generate `API_SECRET` (at least 32 characters) with:

```
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

### 3. Install dependencies

```powershell
cd api;         py -3.14 -m venv .venv; .\.venv\Scripts\Activate.ps1; pip install -r requirements-dev.txt
cd ..\sync;     npm install
cd ..\frontend; npm install
```

On macOS or Linux, use `python3.14 -m venv .venv` and `source .venv/bin/activate`.

### 4. Start the services, in this order: API → sync → frontend

Each one in its own terminal. The sync server needs the API to load documents, so start the API first.

| Service | Command | Address |
|---|---|---|
| API | `cd api` → activate `.venv` → `fastapi dev main.py` | http://127.0.0.1:8000 (docs at `/docs`) |
| Sync | `cd sync` → `npm start` (reads `sync/.env`) | ws://127.0.0.1:1234 |
| Frontend | `cd frontend` → `npm run dev` | http://localhost:3000 |

Open http://localhost:3000, click "Crear documento nuevo" (create new document) and share the link. To try it as a guest, use a private window.

### Tests and linters

- API: `cd api` (with `.venv` active) → `pytest`, `ruff check .`, `ruff format --check .`. The tests use the development database, but they only create and delete their own test data.
- Sync: `cd sync` → `npm test`
- Frontend: `cd frontend` → `npx tsc --noEmit`, `npm run lint`

## Run everything with Docker (one command)

An alternative to the three terminals. It uses its own PostgreSQL database (it starts empty), not the one installed on your computer.

1. Copy `.env.example` (repository root) to `.env` and fill in `POSTGRES_PASSWORD` and `API_SECRET` (`openssl rand -hex 32`). `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` are optional: without them you can only enter as a guest.
2. `docker compose up -d --build`, then open http://localhost:3000.
3. `docker compose down` stops it (documents stay in a Docker volume); `docker compose down -v` also deletes that database.

Only the frontend (3000) and the sync server (1234) are published, and only on `127.0.0.1`. The database and the API stay inside Docker's network. Stop the development servers first, because they use the same ports (or set `FRONTEND_PORT` and `SYNC_PORT` in `.env`; GitHub login only works on 3000, the callback registered in the OAuth App).

---

# Editor colaborativo

[![CI](https://github.com/danirodri04/editor-colaborativo/actions/workflows/ci.yml/badge.svg)](https://github.com/danirodri04/editor-colaborativo/actions/workflows/ci.yml)

Un editor de documentos colaborativo en tiempo real: varias personas editan el mismo documento a la vez, ven los cursores de las demás en vivo y nunca tienen conflictos de edición.

**Estado:** etapas 1 a 5 terminadas (frontend, editor, colaboración en tiempo real, guardado, interfaz y extras). La app no se publica en internet: funciona en local, con los servidores de desarrollo o con Docker Compose. Se hizo una versión para varias empresas (servidor propio por VPN) que después se dejó de lado; está en la rama [`empresa`](../../tree/empresa).

## Funciones

- **Colaboración en tiempo real:** links para compartir (`/doc/<id>`), cursores en vivo con el nombre y el color de cada persona, y lista de quién está conectado. Los cambios se combinan sin conflictos gracias a un CRDT (Yjs).
- **Un link nunca crea documentos:** se crean solo con "Crear documento nuevo" (el servidor elige el id). Un link viejo o mal copiado muestra "No encontramos este documento" en vez de abrir uno vacío.
- **Login con GitHub y modo invitado:** se puede entrar con GitHub (OAuth con PKCE) o seguir editando como invitado, con un nombre de animal al azar.
- **Editor de texto enriquecido (Tiptap):** barra de formato con negrita, cursiva, código, títulos, listas y cita. Se usa con teclado, tiene atajos y funciona en el celular. Deshacer solo revierte tus propios cambios.
- **Historial de versiones:** versiones automáticas (como mucho cada 10 minutos) y "Guardar versión ahora". Hay vista previa de solo lectura, y al restaurar se guarda antes una copia del estado actual y se puede deshacer con Ctrl+Z. Se guardan las últimas 50 versiones por documento. Guardar y restaurar requieren sesión; los invitados pueden mirar.
- **Indicador de conexión:** estados "Conectando…", "Guardando…", "Guardado", "Sin conexión" y "Sin permiso". Sin conexión se puede seguir escribiendo: los cambios se envían al reconectar, y el navegador avisa antes de cerrar la pestaña si hay cambios sin enviar.
- **Guardado en PostgreSQL:** los documentos se guardan como estado binario de Yjs, así no se pierde el historial del CRDT.
- **Seguridad:**
  - El servidor de sincronización solo acepta conexiones con un token firmado de corta duración (JWT de 1 minuto, atado al documento).
  - Las sesiones se guardan como hash en cookies HttpOnly.
  - Encabezados de seguridad: CSP sin `unsafe-eval` en producción, más `frame-ancestors 'none'`.
  - La API está protegida con una clave compartida: solo el servidor de sincronización puede leer o escribir documentos.

## Tecnologías

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, shadcn/ui (Base UI)
- **Editor:** Tiptap 3 (ProseMirror) con las extensiones Collaboration y CollaborationCaret
- **Sincronización en tiempo real:** Yjs (CRDT) y un servidor Hocuspocus 4 (Node.js)
- **API:** FastAPI (Python 3.14), psycopg 3, PyJWT
- **Base de datos:** PostgreSQL

## Arquitectura

```
Navegador ──WebSocket + token──► Hocuspocus (sync/) ──HTTP + X-API-Secret──► FastAPI (api/) ──SQL──► PostgreSQL
   │                                                                            ▲
   └──── Next.js (frontend/) ── /api/auth/*, /api/history/* (mismo origen) ─────┘
```

- El navegador nunca escribe documentos directamente en la API: los carga y guarda el servidor de sincronización.
- Next.js solo reenvía a la API las rutas de login e historial, así no hace falta CORS y las cookies son del propio sitio.

## Estructura

- `frontend/`: app de Next.js (páginas en `frontend/app`, componentes de shadcn en `frontend/components/ui`)
- `sync/`: servidor Hocuspocus para la colaboración en tiempo real
- `api/`: FastAPI + PostgreSQL (documentos, usuarios, sesiones y versiones)

## Cómo levantarlo en local

### Requisitos

- Node.js (probado con la 26) y npm
- Python 3.14
- PostgreSQL (probado con la 19)
- Una OAuth App de GitHub para el login: GitHub → Settings → Developer settings → OAuth Apps, con
  - Homepage URL: `http://localhost:3000`
  - Authorization callback URL: `http://localhost:3000/api/auth/github/callback`

### 1. Base de datos

Crear un usuario y una base (las tablas se crean solas al arrancar la API):

```sql
CREATE USER editor_app WITH PASSWORD 'elegí-una-contraseña';
CREATE DATABASE editor OWNER editor_app;
```

### 2. Archivos de entorno

Copiar las plantillas y completar los valores reales. Los `.env` están ignorados por Git y nunca se suben.

- `api/.env.example` → `api/.env`: `DATABASE_URL`, `API_SECRET`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` (y, opcional, `APP_URL`)
- `sync/.env.example` → `sync/.env`: `API_URL` y la **misma** `API_SECRET` que la API

Para generar `API_SECRET` (al menos 32 caracteres):

```
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

### 3. Instalar dependencias

```powershell
cd api;         py -3.14 -m venv .venv; .\.venv\Scripts\Activate.ps1; pip install -r requirements-dev.txt
cd ..\sync;     npm install
cd ..\frontend; npm install
```

En macOS o Linux: `python3.14 -m venv .venv` y `source .venv/bin/activate`.

### 4. Levantar los servicios, en este orden: API → sync → frontend

Cada uno en su propia terminal. El servidor de sincronización necesita la API para cargar los documentos, por eso la API va primero.

| Servicio | Comando | Dirección |
|---|---|---|
| API | `cd api` → activar `.venv` → `fastapi dev main.py` | http://127.0.0.1:8000 (documentación en `/docs`) |
| Sync | `cd sync` → `npm start` (lee `sync/.env`) | ws://127.0.0.1:1234 |
| Frontend | `cd frontend` → `npm run dev` | http://localhost:3000 |

Abrir http://localhost:3000, tocar "Crear documento nuevo" y compartir el link. Para probar como invitado, usar una ventana de incógnito.

### Pruebas y revisión del código

- API: `cd api` (con `.venv` activo) → `pytest`, `ruff check .`, `ruff format --check .`. Las pruebas usan la base de desarrollo, pero solo crean y borran sus propios datos de prueba.
- Sync: `cd sync` → `npm test`
- Frontend: `cd frontend` → `npx tsc --noEmit`, `npm run lint`

## Levantar todo con Docker (un solo comando)

Alternativa a las tres terminales. Usa su propia base PostgreSQL (arranca vacía), no la instalada en la computadora.

1. Copiar `.env.example` (raíz del repositorio) a `.env` y completar `POSTGRES_PASSWORD` y `API_SECRET` (`openssl rand -hex 32`). `GITHUB_CLIENT_ID` y `GITHUB_CLIENT_SECRET` son opcionales: sin ellos solo se entra como invitado.
2. `docker compose up -d --build` y abrir http://localhost:3000.
3. `docker compose down` lo apaga (los documentos quedan en un volumen de Docker); `docker compose down -v` borra también esa base.

Solo se publican el frontend (3000) y el sync (1234), y solo en `127.0.0.1`. La base y la API quedan dentro de la red de Docker. Antes hay que apagar los servidores de desarrollo, porque usan los mismos puertos (o cambiar `FRONTEND_PORT` y `SYNC_PORT` en `.env`; el login con GitHub solo funciona en 3000, el callback registrado en la OAuth App).
