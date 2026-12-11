# Editor colaborativo en tiempo real

Aplicación web donde varias personas editan el mismo documento a la vez, viendo cambios y cursores de los demás al instante.

## Stack
- Frontend: Next.js + TypeScript + shadcn/ui
- Editor: CodeMirror 6
- Sincronización: Yjs (CRDT) + servidor Node.js con Hocuspocus (carpeta sync/)
- API: FastAPI (Python) + PostgreSQL (carpeta api/)
- Despliegue: Vercel (frontend), Fly.io / Railway / Render (servidores)

## Estructura
- frontend/  Next.js
- sync/      servidor de sincronización
- api/       FastAPI + PostgreSQL
- repaso/    ejercicios de JavaScript

## Etapas
1. Frontend base: proyecto Next.js con TypeScript funcionando
2. Editor: CodeMirror en una página
3. Colaboración: servidor sync + Yjs, dos pestañas editando a la vez, cursores visibles
4. API y persistencia: FastAPI + PostgreSQL, guardar documentos y usuarios
5. Interfaz y extras: shadcn/ui, login, salas con links, historial
6. Cierre: deploy, tests, README en inglés, post técnico

## Reglas de trabajo
- Escribo el código yo; la IA explica qué, dónde y por qué. Tambien si pido que me generes código, que me lo generes de manera fácil de leer con buenas practicas y que revises el código una vez terminado. Tamvien que cada etapa termina con el código revisado y subi a GitHub con un commit descriptivo. Asi tengo un historial limpio que mostrar. 
- Commits chicos y claros
- Anoto lo aprendido en notas.md

## Estado actual
- Etapa 1 (base del frontend): hecha.
- Etapa 2 (editor CodeMirror): hecha. Componente en `frontend/app/components/Editor.tsx`.
- Etapa 3 (colaboración): funcionando. Dos pestañas editan el mismo documento en tiempo real,
con cursores de otros usuarios y sin conflictos de edición.
- Servidor de sincronización Hocuspocus en `sync/` (puerto 1234).
- Guardado funcionando: Hocuspocus carga y guarda cada documento a través de la API (probado reiniciando sync).
- Observado: tras reinicios llegan ráfagas de `GET` repetidos (reconexiones del provider y/o Strict Mode de React en desarrollo). No es un bucle ni rompe nada; revisar en etapa 5.
- API y sync escuchan solo en `127.0.0.1` (no accesibles desde otros dispositivos de la red hasta el deploy).
- Orden de arranque recomendado: API → sync (si sync arranca primero, falla la carga hasta que la API esté lista).
- Etapa 4 (persistencia): hecha.
- Etapa 5 (interfaz y extras): en curso. Paso 5.3 hecho (revisado por el usuario en el navegador). Próximo: 5.4 (login).
- Idea del usuario para más adelante: enriquecer el área del editor (hoy es solo un cuadro de texto). Ver opciones en el paso 5.8.
- Interfaz con shadcn/ui (preset del usuario `b6Fl8geGo`: estilo maia, base stone, acento ámbar, Montserrat, Remix Icon): barra superior con usuarios conectados, "Copiar link" (toast con sonner) y modo claro/oscuro (next-themes). Editor con tema propio que usa las variables de color.
- Nombre y color por usuario funcionando (5.2): verificado con dos clientes simulados y observando las 3 ventanas reales del usuario (cada una con identidad propia).
- Salas con links funcionando: inicio con "Crear documento nuevo", cada documento en `/doc/[id]`; probado por el usuario en el navegador (mismo link sincroniza, documento nuevo arranca vacío, el anterior conserva su texto).

### Etapa 5: pasos
1. [x] Salas con links: inicio con botón "Crear documento nuevo" (`crypto.randomUUID()`), ruta `/doc/[id]`, el editor usa el `id` como nombre del documento.
2. [x] Nombre y color distinto por usuario (awareness).
3. [x] Interfaz con shadcn/ui: barra superior, botón "Copiar link", lista de quién está conectado.
   Incluye evitar colores repetidos entre los conectados a un mismo documento (en la prueba del 5.2, 2 de 3 usuarios salieron naranja).
4. [ ] Login (decidir enfoque).
5. [ ] Permisos: el sync verifica quién se conecta.
6. [ ] Historial de versiones.
7. [ ] Revisión, linters, commit y push.
8. [ ] (Propuesto) Mejorar el área del editor: título del documento, barra de estado (guardado, conexión, palabras) y quizás formato Markdown. A definir con el usuario.
- Prueba completa en el navegador (4.6) aprobada: el texto sobrevive a cerrar todas las pestañas, reiniciar sync y reiniciar API + sync. Con la API caída, sync no abre el documento y se recupera solo.
- `sync/` usa `@hocuspocus/extension-database` 4.10.0: `loadDocument` (GET) y `saveDocument` (PUT) contra la API, con header `X-API-Secret`. Se levanta con `npm start` (lee `sync/.env`).
- La API exige `X-API-Secret` en `/documents/...` (`api/security.py`); `/health` es público.
- Endpoints `GET /documents/{name}` (200 bytes / 404) y `PUT /documents/{name}` (204 / 400 si vacío) funcionando, probados con bytes y con un documento Yjs real.
- API en `api/`: Python 3.14.11 con `.venv`, FastAPI 0.167.0, puerto 8000. Lee `DATABASE_URL` de `api/.env` (`config.py`),
se conecta con psycopg (`database.py`), crea la tabla `documents` al arrancar y `GET /health` chequea la base.
- PostgreSQL 19.0 instalado en Windows (servicio `postgresql-x64-19`, puerto 5432). Usuario `editor_app`, dueño de la base `editor`.

### Etapa 4: pasos
1. [x] Instalar PostgreSQL, crear el usuario `editor_app` y la base `editor`, y conectarse con `psql`.
2. [x] Instalar Python, crear `api/` con entorno virtual y un FastAPI mínimo con `GET /health`.
3. [x] Conectar FastAPI a PostgreSQL (variables de entorno) y crear la tabla `documents`.
4. [x] Endpoints `GET` y `PUT /documents/{name}` que leen y guardan el estado binario de Yjs.
5. [x] En `sync/`, agregar `@hocuspocus/extension-database` con `fetch` y `store` que llaman a la API.
   Incluye proteger la API con una clave secreta compartida (header) entre sync y API, y codificar el nombre del documento en la URL (`encodeURIComponent`).
6. [x] Prueba completa: escribir, cerrar todas las pestañas, reiniciar los servidores y ver que el texto vuelve.
7. [x] Revisión, sumar `ruff` (linter de Python) para `api/`, `.gitignore`/`.env.example`, notas y commit.

## Registro de decisiones

- 2026-12-10: se descartó `src/`; se usan los valores por defecto de Next.js.
- 2026-12-10: CodeMirror 6 instalado como `codemirror`, `@codemirror/state` y `@codemirror/view`.
- 2026-12-10: Colaboración con `yjs`, `@hocuspocus/provider` y `y-codemirror.next` en el frontend,
y `@hocuspocus/server` en `sync/`.
- 2026-12-10: Se usa `y-codemirror.next` (estable, Yjs v13) y no los paquetes `@y/*`, que son la línea inestable.
- 2026-12-10: `sync/` usa `"type": "module"` en su `package.json` y tiene su propio `.gitignore` para `node_modules/`.
- 2026-12-10: Flujo de guardado: Hocuspocus (`extension-database`) → API FastAPI → PostgreSQL. El navegador no habla con la API para guardar.
- 2026-12-10: Se guarda el estado binario de Yjs (`bytea`), no el texto plano, para no perder el historial del CRDT.
- 2026-12-10: PostgreSQL se instala directo en Windows (instalador oficial), no con Docker, para aprender con menos piezas. Docker queda para la etapa de deploy.
- 2026-12-10: Python 3.14 (no 3.15, por compatibilidad de librerías) con `venv` + `pip`; dependencias fijadas en `api/requirements.txt`. `api/` tiene su propio `.gitignore`.
- 2026-12-11: Driver `psycopg[binary]` 3.3.10 (sincrónico, una conexión por pedido; pool más adelante) y `pydantic-settings` 2.16.4 para leer `.env`.
- 2026-12-11: Tabla `documents(name TEXT PK, content BYTEA, updated_at TIMESTAMPTZ)`, creada con `CREATE TABLE IF NOT EXISTS` en el `lifespan` de FastAPI. Sin herramienta de migraciones por ahora.
- 2026-12-11: Desde ahora Claude escribe el código y corre las pruebas; siempre explica qué, dónde y por qué (objetivo: aprender para entrevistas).
- 2026-12-11: Los documentos viajan como bytes crudos (`application/octet-stream`), no JSON/base64. Guardado con upsert (`INSERT ... ON CONFLICT DO UPDATE`) y parámetros `%s` (evita inyección SQL). El `PUT` es `async` para leer el cuerpo y usa `run_in_threadpool` para no bloquear con psycopg sincrónico.
- 2026-12-11: Autenticación entre servicios con clave compartida en el header `X-API-Secret` (comparada con `secrets.compare_digest`). La clave vive en `api/.env` y `sync/.env` (ignorados por Git).
- 2026-12-11: `sync/` lee su `.env` con `node --env-file=.env` (nativo de Node, sin `dotenv`). Pedidos a la API con timeout de 5 s; si la carga falla, Hocuspocus no abre el documento (mejor que abrirlo vacío y pisar lo guardado).
- 2026-12-11: Linter/formateador de la API: `ruff` 0.17.7 (`api/ruff.toml`, reglas E, W, F, I, B, UP), en `api/requirements-dev.txt` separado de las dependencias de producción.
- 2026-12-11: Sync escucha en `127.0.0.1` (antes `0.0.0.0`): sin autenticación de usuarios, no debe ser accesible desde la red local. Desarrollar y probar todo localmente; la configuración de red se revisa en el deploy (etapa 6).
- 2026-12-11: Next.js 16 cambió APIs: leer la doc incluida en `frontend/node_modules/next/dist/docs/` antes de escribir código (lo pide `frontend/AGENTS.md`). `params` de las páginas es una Promise (`await params`) y se tipa con `PageProps<"/ruta">`.
- 2026-12-11: Salas: el id del documento es un UUID generado en el navegador (`crypto.randomUUID()`) y va en la URL `/doc/[id]`. La página valida el id (letras, números y guiones, hasta 64) y responde 404 si no cumple. `crypto.randomUUID()` requiere contexto seguro (localhost o HTTPS).
- 2026-12-11: El frontend tiene `cacheComponents: true` (Next 16): leer `params` fuera de `<Suspense>` da el error "runtime data during prerendering". Solución recomendada por la doc: la página es una cáscara estática y un componente hijo (`DocumentEditor`) hace `await params` dentro de `<Suspense>`. No usar `export const instant = false` solo para silenciar el error. Efecto: un id inválido muestra la página 404 de Next pero con código HTTP 200 (por el streaming); aceptable porque estas páginas no se indexan.
- 2026-12-11: Al probar páginas de Next, revisar también el registro del servidor de desarrollo: algunos errores no cambian el código HTTP.
- 2026-12-11: Identidad sin login (`frontend/app/lib/user.ts`): nombre (animal + número) y color de una paleta de 8, elegidos al azar la primera vez y guardados en `localStorage`. Lo leído se valida (formato de color, largo del nombre); si falta, está roto o `localStorage` está bloqueado, se genera uno nuevo. Pestañas del mismo navegador comparten identidad. Se reemplazará/complementará con el login (5.4).
- 2026-12-11: shadcn/ui 4.24.1 instalado con `init --preset b6Fl8geGo` (diseñado por el usuario en ui.shadcn.com/create). Componentes en `frontend/components/ui/` (generados por shadcn) y propios en `frontend/app/components/`. Dependencias nuevas verificadas: `cn` (de shadcn, reemplaza clsx + tailwind-merge, sin scripts de instalación), `@base-ui/react`, `@remixicon/react`, `next-themes`, `sonner`, `tw-animate-css`.
- 2026-12-11: Contraste del preset medido con la fórmula WCAG: todos los pares cumplen AA (botón ámbar 4.87:1 en claro y 6.88:1 en oscuro). Se sacaron el naranja y el mostaza de la paleta de cursores (a 5° y 15° del ámbar) y se agregaron verde azulado e índigo.
- 2026-12-11: Colores sin repetir: si otra persona (otro nombre) ya usa mi color, el de clientId mayor toma el primer color libre, solo para esa sesión. Las pestañas del mismo navegador cuentan como una persona. Los estados de awareness de otros se validan antes de usarlos. Lógica en funciones puras de `lib/user.ts`, probadas aparte.
- 2026-12-11: El texto del editor usa Geist Mono (monoespaciada) y la interfaz Montserrat. Se quitó Geist Sans, que quedó sin uso.