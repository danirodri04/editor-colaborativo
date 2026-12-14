# Collaborative Editor

[![CI](https://github.com/danirodri04/editor-colaborativo/actions/workflows/ci.yml/badge.svg)](https://github.com/danirodri04/editor-colaborativo/actions/workflows/ci.yml)

A real-time collaborative document editor, like a small Google Docs: several people edit the same document at once, see each other's cursors live, and never get edit conflicts. It is a portfolio project that runs locally with one Docker command. The interface is in Spanish.

[Versión en español más abajo](#editor-colaborativo)

![Two browser windows typing in the same document at the same time](docs/images/collaboration.gif)

## Features

- **Real-time collaboration:** share a link (`/doc/<id>`) and edit together, with live cursors showing each person's name and color and a list of who is connected. Edits merge without conflicts thanks to a CRDT (Yjs).
- **Rich-text editor (Tiptap):** bold, italic, code, headings, lists and quotes from a keyboard-accessible toolbar or with shortcuts. Undo only reverts your own changes, never someone else's.
- **GitHub login, or guest mode:** sign in with GitHub, or edit right away as a guest with a random animal name.
- **Version history:** automatic versions (at most every 10 minutes) and "save version now". Every version has a read-only preview. Restoring first saves a copy of the current state and can be undone with Ctrl+Z.
- **Connection indicator:** connecting, saving, saved, offline and no-permission states. You can keep typing offline (changes are sent when the connection returns), and the browser warns you before closing the tab with unsent changes.
- **Links never create documents:** documents are created only with "Crear documento nuevo" (the server picks the id). An old or mistyped link shows "document not found" instead of silently opening an empty document.

| Editor (light mode) | Version history (dark mode) |
|---|---|
| ![Editor with formatting and another person's cursor](docs/images/editor.png) | ![Version history with a read-only preview](docs/images/history.png) |

## Architecture

```mermaid
flowchart LR
  B["Browser<br/>Next.js · Tiptap · Yjs"]
  N["Next.js server<br/>frontend/"]
  S["Hocuspocus<br/>sync/"]
  A["FastAPI<br/>api/"]
  P[("PostgreSQL")]
  G["GitHub OAuth"]
  B -- "pages and /api/auth, /api/doc, /api/history" --> N
  N -- "rewrites, same origin" --> A
  B -- "WebSocket + 1-minute JWT" --> S
  S -- "load / save Yjs state, X-API-Secret" --> A
  A -- "SQL" --> P
  A -. "login with PKCE" .-> G
```

- The browser edits a Yjs document and exchanges changes with the sync server (Hocuspocus) over a WebSocket.
- The sync server loads and saves each document through the API. The browser never writes documents to the API directly.
- Next.js forwards only the login, document and history routes to the API: same origin, so no CORS and first-party cookies.

**Stack:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, shadcn/ui · Tiptap 3 (ProseMirror) · Yjs + Hocuspocus 4 (Node.js) · FastAPI (Python 3.14), psycopg 3, PyJWT · PostgreSQL 19 · Docker Compose · GitHub Actions.

## Run it with Docker (one command)

You only need [Docker](https://docs.docker.com/get-docker/) with Docker Compose. First create a `.env` file with two random secrets, then start everything.

**macOS, Linux or Git Bash:**

```bash
git clone https://github.com/danirodri04/editor-colaborativo.git
cd editor-colaborativo
printf 'POSTGRES_PASSWORD=%s\nAPI_SECRET=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env
docker compose up -d --build
```

**Windows PowerShell:**

```powershell
git clone https://github.com/danirodri04/editor-colaborativo.git
cd editor-colaborativo
function New-Secret { $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | ForEach-Object { $_.ToString('x2') }) }
"POSTGRES_PASSWORD=$(New-Secret)`nAPI_SECRET=$(New-Secret)" | Set-Content -Encoding ascii .env
docker compose up -d --build
```

Open http://localhost:3000 and click **"Crear documento nuevo"** (create new document). To see the collaboration, open the same link in a private window: it joins as a second guest.

- Stop it with `docker compose down`. Documents are kept in a Docker volume; `docker compose down -v` deletes them too.
- Only the frontend (port 3000) and the sync server (port 1234) are published, and only on `127.0.0.1`. The database and the API stay inside Docker's network.

### Optional: GitHub login

Without it, everyone enters as a guest, which is enough to try everything except saving and restoring versions.

1. On GitHub: Settings → Developer settings → OAuth Apps → New OAuth App, with
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL: `http://localhost:3000/api/auth/github/callback`
2. Add these two lines to `.env`, with your app's Client ID and a client secret:
   ```
   GITHUB_CLIENT_ID=...
   GITHUB_CLIENT_SECRET=...
   ```
3. Run `docker compose up -d` again.

`.env.example` documents every variable, including `FRONTEND_PORT` and `SYNC_PORT` for other ports (GitHub login only works on port 3000, the registered callback).

## Technical and security decisions

- **CRDT instead of locks or "last write wins":** Yjs lets every client edit its own copy and converge to the same result in any order. Documents are stored as binary Yjs state (`bytea`), not plain text, so the CRDT history is not lost.
- **Who can connect to the sync server:** the API issues a JWT (HS256) that lives 1 minute and is bound to one document. The sync server checks the signature, a fixed algorithm (so `alg: none` is rejected), issuer, audience, expiry and document. The signing key is derived from `API_SECRET` with HKDF (RFC 5869), so one secret is never reused for two purposes.
- **Sessions:** a random 256-bit token in an `HttpOnly`, `SameSite=Lax` cookie. Only its SHA-256 hash is stored, so a database leak does not leak sessions. Logging out deletes the row (real revocation), and POST routes also check `Origin` (CSRF).
- **GitHub OAuth without libraries:** `state` + PKCE S256, `iss` check (RFC 9207), no scopes (public profile only) and open-redirect protection. The GitHub access token is never stored.
- **Same origin:** Next.js rewrites only the public API routes. The internal routes (the sync server reading and writing documents with `X-API-Secret`) cannot be reached from the browser.
- **Security headers:** a CSP without `unsafe-eval` in production, `frame-ancestors 'none'`, `nosniff` and a strict `Referrer-Policy`. The CSP keeps `unsafe-inline`, because nonces would make every page dynamic and break Next's static shell (documented trade-off).
- **Documents only exist when someone creates them:** server-generated UUIDs (122 random bits). Neither the sync token nor saving creates documents.
- **Collaborative undo:** Tiptap's own history is off. Undo uses Yjs' `UndoManager`, which only reverts your changes.
- **Offline:** a clear warning and `beforeunload` while changes are unsent. There is no IndexedDB copy, on purpose: it would keep documents on shared computers after logging out.
- **Docker:** non-root containers, Next.js standalone build, ports bound to `127.0.0.1`, and Compose refuses to start without the required secrets.
- **Tests and CI:** pytest against a real PostgreSQL (the tests create and delete only their own data), Node's built-in test runner for the sync server, plus ruff, `tsc`, ESLint and the production build. GitHub Actions runs everything on each push, and also builds the Docker images.

A multi-company version (a private server reached over VPN, with username and password login, an admin screen, Caddy with internal HTTPS and daily backups) was built and then set aside. It lives in the [`empresa`](https://github.com/danirodri04/editor-colaborativo/tree/empresa) branch.

## Development without Docker

Requirements: Node.js 26, Python 3.14 and PostgreSQL (tested with 19).

1. **Database:** `CREATE USER editor_app WITH PASSWORD '...'; CREATE DATABASE editor OWNER editor_app;` (the API creates the tables when it starts).
2. **Environment files** (git-ignored):
   - `api/.env.example` → `api/.env`: `DATABASE_URL`, `API_SECRET` (32+ characters), `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`.
   - `sync/.env.example` → `sync/.env`: `API_URL` and the **same** `API_SECRET`.
3. **Dependencies:** `cd api` → `py -3.14 -m venv .venv` → activate it → `pip install -r requirements-dev.txt`; then `npm install` in `sync/` and in `frontend/`.
4. **Start, in this order** (each in its own terminal):

| Service | Command | Address |
|---|---|---|
| API | `cd api` → activate `.venv` → `fastapi dev main.py` | http://127.0.0.1:8000 (docs at `/docs`) |
| Sync | `cd sync` → `npm start` | ws://127.0.0.1:1234 |
| Frontend | `cd frontend` → `npm run dev` | http://localhost:3000 |

**Tests and linters** (the same ones CI runs):
- API: `pytest`, `ruff check .` and `ruff format --check .`
- Sync: `npm test`
- Frontend: `npx next typegen`, `npx tsc --noEmit`, `npm run lint` and `npm run build`

## Project structure

- `frontend/`: Next.js app (pages in `frontend/app`, shadcn/ui components in `frontend/components/ui`)
- `sync/`: Hocuspocus server for real-time collaboration
- `api/`: FastAPI + PostgreSQL (documents, users, sessions, versions)
- `compose.yaml`, `*/Dockerfile`: run everything with Docker
- `.github/workflows/ci.yml`: continuous integration
- `docs/images/`: README screenshots

---

# Editor colaborativo

[![CI](https://github.com/danirodri04/editor-colaborativo/actions/workflows/ci.yml/badge.svg)](https://github.com/danirodri04/editor-colaborativo/actions/workflows/ci.yml)

Un editor de documentos colaborativo en tiempo real, como un Google Docs chico: varias personas editan el mismo documento a la vez, ven los cursores de las demás en vivo y nunca tienen conflictos de edición. Es un proyecto de portfolio que corre en local con un solo comando de Docker.

![Dos ventanas del navegador escribiendo a la vez en el mismo documento](docs/images/collaboration.gif)

## Funciones

- **Colaboración en tiempo real:** compartís un link (`/doc/<id>`) y editan juntos, con cursores en vivo que muestran el nombre y el color de cada persona, y la lista de quién está conectado. Los cambios se combinan sin conflictos gracias a un CRDT (Yjs).
- **Editor de texto enriquecido (Tiptap):** negrita, cursiva, código, títulos, listas y cita desde una barra que se usa con teclado o con atajos. Deshacer solo revierte tus propios cambios, nunca los de otra persona.
- **Login con GitHub o modo invitado:** se entra con GitHub, o se edita enseguida como invitado, con un nombre de animal al azar.
- **Historial de versiones:** versiones automáticas (como mucho cada 10 minutos) y "Guardar versión ahora". Cada versión tiene vista previa de solo lectura. Al restaurar se guarda antes una copia del estado actual, y se puede deshacer con Ctrl+Z.
- **Indicador de conexión:** estados "Conectando…", "Guardando…", "Guardado", "Sin conexión" y "Sin permiso". Sin conexión se puede seguir escribiendo (los cambios se envían al volver la conexión), y el navegador avisa antes de cerrar la pestaña si hay cambios sin enviar.
- **Un link nunca crea documentos:** se crean solo con "Crear documento nuevo" (el servidor elige el id). Un link viejo o mal copiado muestra "No encontramos este documento" en vez de abrir uno vacío sin avisar.

| Editor (modo claro) | Historial de versiones (modo oscuro) |
|---|---|
| ![Editor con formato y el cursor de otra persona](docs/images/editor.png) | ![Historial de versiones con vista previa](docs/images/history.png) |

## Arquitectura

```mermaid
flowchart LR
  B["Navegador<br/>Next.js · Tiptap · Yjs"]
  N["Servidor Next.js<br/>frontend/"]
  S["Hocuspocus<br/>sync/"]
  A["FastAPI<br/>api/"]
  P[("PostgreSQL")]
  G["OAuth de GitHub"]
  B -- "páginas y /api/auth, /api/doc, /api/history" --> N
  N -- "rewrites, mismo origen" --> A
  B -- "WebSocket + JWT de 1 minuto" --> S
  S -- "carga / guarda el estado de Yjs, X-API-Secret" --> A
  A -- "SQL" --> P
  A -. "login con PKCE" .-> G
```

- El navegador edita un documento Yjs e intercambia los cambios con el servidor de sincronización (Hocuspocus) por WebSocket.
- El servidor de sincronización carga y guarda cada documento a través de la API. El navegador nunca le escribe documentos a la API directamente.
- Next.js solo le pasa a la API las rutas de login, documentos e historial: mismo origen, así que no hay CORS y las cookies son propias.

**Tecnologías:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS, shadcn/ui · Tiptap 3 (ProseMirror) · Yjs + Hocuspocus 4 (Node.js) · FastAPI (Python 3.14), psycopg 3, PyJWT · PostgreSQL 19 · Docker Compose · GitHub Actions.

## Levantarlo con Docker (un solo comando)

Solo hace falta [Docker](https://docs.docker.com/get-docker/) con Docker Compose. Primero se crea un archivo `.env` con dos claves al azar, y después se levanta todo.

**macOS, Linux o Git Bash:**

```bash
git clone https://github.com/danirodri04/editor-colaborativo.git
cd editor-colaborativo
printf 'POSTGRES_PASSWORD=%s\nAPI_SECRET=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env
docker compose up -d --build
```

**Windows PowerShell:**

```powershell
git clone https://github.com/danirodri04/editor-colaborativo.git
cd editor-colaborativo
function New-Secret { $b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | ForEach-Object { $_.ToString('x2') }) }
"POSTGRES_PASSWORD=$(New-Secret)`nAPI_SECRET=$(New-Secret)" | Set-Content -Encoding ascii .env
docker compose up -d --build
```

Abrir http://localhost:3000 y tocar **"Crear documento nuevo"**. Para ver la colaboración, abrir el mismo link en una ventana de incógnito: entra como un segundo invitado.

- Se apaga con `docker compose down`. Los documentos quedan en un volumen de Docker; `docker compose down -v` los borra también.
- Solo se publican el frontend (puerto 3000) y el sync (puerto 1234), y solo en `127.0.0.1`. La base y la API quedan dentro de la red de Docker.

### Opcional: login con GitHub

Sin esto, todos entran como invitados, y se puede probar todo menos guardar y restaurar versiones.

1. En GitHub: Settings → Developer settings → OAuth Apps → New OAuth App, con
   - Homepage URL: `http://localhost:3000`
   - Authorization callback URL: `http://localhost:3000/api/auth/github/callback`
2. Agregar estas dos líneas a `.env`, con el Client ID de la app y un client secret:
   ```
   GITHUB_CLIENT_ID=...
   GITHUB_CLIENT_SECRET=...
   ```
3. Volver a correr `docker compose up -d`.

`.env.example` documenta todas las variables, incluidas `FRONTEND_PORT` y `SYNC_PORT` para usar otros puertos (el login con GitHub solo funciona en el 3000, el callback registrado).

## Decisiones técnicas y de seguridad

- **CRDT en vez de bloqueos o "gana el último":** con Yjs cada cliente edita su propia copia y todas llegan al mismo resultado, sin importar el orden. Los documentos se guardan como estado binario de Yjs (`bytea`), no como texto, para no perder el historial del CRDT.
- **Quién puede conectarse al sync:** la API emite un JWT (HS256) que dura 1 minuto y está atado a un documento. El sync verifica la firma, el algoritmo fijo (así se rechaza `alg: none`), el emisor, la audiencia, el vencimiento y el documento. La clave se deriva de `API_SECRET` con HKDF (RFC 5869), para no usar el mismo secreto para dos cosas.
- **Sesiones:** un token aleatorio de 256 bits en una cookie `HttpOnly` y `SameSite=Lax`. En la base solo se guarda su hash SHA-256, así una filtración de la base no filtra sesiones. Cerrar sesión borra la fila (revocación real), y las rutas POST además controlan el `Origin` (CSRF).
- **OAuth con GitHub sin librerías:** `state` + PKCE S256, control de `iss` (RFC 9207), sin permisos extra (solo el perfil público) y protección contra redirecciones abiertas. El token de GitHub nunca se guarda.
- **Mismo origen:** Next.js solo reenvía las rutas públicas de la API. Las internas (el sync leyendo y guardando documentos con `X-API-Secret`) no se pueden alcanzar desde el navegador.
- **Encabezados de seguridad:** CSP sin `unsafe-eval` en producción, `frame-ancestors 'none'`, `nosniff` y un `Referrer-Policy` estricto. La CSP mantiene `unsafe-inline`, porque con nonces todas las páginas pasarían a ser dinámicas y se rompería el armazón estático de Next (es una concesión documentada).
- **Los documentos existen solo si alguien los crea:** el servidor genera los UUID (122 bits al azar). Ni el token del sync ni el guardado crean documentos.
- **Deshacer colaborativo:** el historial propio de Tiptap está apagado. Deshacer usa el `UndoManager` de Yjs, que solo revierte tus cambios.
- **Sin conexión:** aviso claro y `beforeunload` mientras hay cambios sin enviar. No se guarda una copia en IndexedDB, a propósito: quedaría en computadoras compartidas después de cerrar sesión.
- **Docker:** contenedores sin privilegios de root, build `standalone` de Next.js, puertos solo en `127.0.0.1`, y Compose no arranca si faltan los secretos obligatorios.
- **Pruebas e integración continua:** pytest contra un PostgreSQL de verdad (las pruebas crean y borran solo sus propios datos), el corredor de pruebas nativo de Node para el sync, y además ruff, `tsc`, ESLint y el build de producción. GitHub Actions corre todo en cada push y además construye las imágenes de Docker.

Se hizo también una versión para varias empresas (servidor propio por VPN, con login con usuario y contraseña, pantalla de administración, Caddy con HTTPS interno y backups diarios) que después se dejó de lado. Está en la rama [`empresa`](https://github.com/danirodri04/editor-colaborativo/tree/empresa).

## Desarrollo sin Docker

Requisitos: Node.js 26, Python 3.14 y PostgreSQL (probado con 19).

1. **Base de datos:** `CREATE USER editor_app WITH PASSWORD '...'; CREATE DATABASE editor OWNER editor_app;` (la API crea las tablas al arrancar).
2. **Archivos de entorno** (ignorados por Git):
   - `api/.env.example` → `api/.env`: `DATABASE_URL`, `API_SECRET` (32 caracteres o más), `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`.
   - `sync/.env.example` → `sync/.env`: `API_URL` y la **misma** `API_SECRET`.
3. **Dependencias:** `cd api` → `py -3.14 -m venv .venv` → activarlo → `pip install -r requirements-dev.txt`; después `npm install` en `sync/` y en `frontend/`.
4. **Levantar, en este orden** (cada uno en su terminal):

| Servicio | Comando | Dirección |
|---|---|---|
| API | `cd api` → activar `.venv` → `fastapi dev main.py` | http://127.0.0.1:8000 (documentación en `/docs`) |
| Sync | `cd sync` → `npm start` | ws://127.0.0.1:1234 |
| Frontend | `cd frontend` → `npm run dev` | http://localhost:3000 |

**Pruebas y revisión** (las mismas que corre CI):
- API: `pytest`, `ruff check .` y `ruff format --check .`
- Sync: `npm test`
- Frontend: `npx next typegen`, `npx tsc --noEmit`, `npm run lint` y `npm run build`

## Estructura

- `frontend/`: aplicación Next.js (páginas en `frontend/app`, componentes de shadcn/ui en `frontend/components/ui`)
- `sync/`: servidor Hocuspocus para la colaboración en tiempo real
- `api/`: FastAPI + PostgreSQL (documentos, usuarios, sesiones, versiones)
- `compose.yaml`, `*/Dockerfile`: levantar todo con Docker
- `.github/workflows/ci.yml`: integración continua
- `docs/images/`: capturas del README
