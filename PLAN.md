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
- Etapa 5 (interfaz y extras): en curso. Paso 5.3 hecho. Editor tipo documento con CodeMirror + Markdown commiteado (versión intermedia). En curso: 5.4 (login). 5.4.1 a 5.4.3 hechos (OAuth App local creada, callback `http://localhost:3000/api/auth/github/callback`). 5.4.4 hecho: 57 pruebas aprobadas, client secret rotado y login real con GitHub probado por el usuario (login → callback 303 → sesión → logout 204 → invitado). 5.4 terminado. 5.9 terminado (indicador, aviso sin conexión y `beforeunload`; 11 pruebas unitarias + prueba de corte y reconexión con servidor temporal). 5.8.1 y 5.8.2 hechos: el editor ya es Tiptap y los 8 documentos están convertidos y verificados (4 con texto, idéntico al original; 4 vacíos). 5.8 terminado (editor Tiptap, barra de formato, documentos convertidos; revisión con todas las pruebas y linters en verde). Siguiente: 5.5 (permisos).
- Orden acordado (confirmado por el usuario): 5.4.6 → 5.9 → 5.8 → 5.5 → 5.6 → 5.7.
- Interfaz con shadcn/ui (preset del usuario `b6Fl8geGo`: estilo maia, base stone, acento ámbar, Montserrat, Remix Icon): barra superior con usuarios conectados, "Copiar link" (toast con sonner) y modo claro/oscuro (next-themes). Editor con tema propio que usa las variables de color.
- Nombre y color por usuario funcionando (5.2): verificado con dos clientes simulados y observando las 3 ventanas reales del usuario (cada una con identidad propia).
- Salas con links funcionando: inicio con "Crear documento nuevo", cada documento en `/doc/[id]`; probado por el usuario en el navegador (mismo link sincroniza, documento nuevo arranca vacío, el anterior conserva su texto).

### Etapa 5: pasos
1. [x] Salas con links: inicio con botón "Crear documento nuevo" (`crypto.randomUUID()`), ruta `/doc/[id]`, el editor usa el `id` como nombre del documento.
2. [x] Nombre y color distinto por usuario (awareness).
3. [x] Interfaz con shadcn/ui: barra superior, botón "Copiar link", lista de quién está conectado.
   Incluye evitar colores repetidos entre los conectados a un mismo documento (en la prueba del 5.2, 2 de 3 usuarios salieron naranja).
4. [x] Login con GitHub (OAuth) + modo invitado. Enfoque decidido (ver registro de decisiones).
   1. [x] Puente frontend → API: rewrite de Next solo para `/api/auth/*` → `http://127.0.0.1:8000/auth/*` (mismo origen, sin CORS). `GET /auth/me` responde "invitado" por ahora.
   2. [x] Tablas `users` y `sessions` (`CREATE TABLE IF NOT EXISTS`; `documents` no se toca) y funciones de sesión (token aleatorio, guardado como hash SHA-256, vencimiento) con pruebas (pytest).
   3. [x] El usuario crea la OAuth App en GitHub y carga `GITHUB_CLIENT_ID` y `GITHUB_CLIENT_SECRET` en `api/.env` (Claude agrega las variables vacías a `.env.example`).
   4. [x] Flujo OAuth en la API: `/auth/github/login` (state + PKCE S256), `/auth/github/callback` (verifica state, canjea el code, lee el perfil, guarda usuario, crea sesión y cookie), `POST /auth/logout`.
   5. [x] Frontend: "Ingresar con GitHub" o avatar + "Salir" en la barra. Con sesión, el nombre de GitHub reemplaza al animal en cursores y lista de conectados. El invitado sigue igual.
   6. [x] Pruebas y revisión: login, logout, sesión vencida, cookie alterada, invitado; ruff, lint, notas y PLAN.
5. [ ] Permisos: el sync verifica quién se conecta.
6. [ ] Historial de versiones.
7. [ ] Revisión, linters, commit y push. Incluye: agregar encabezados de seguridad al frontend (CSP sin `unsafe-eval`, `frame-ancestors`, `X-Content-Type-Options`, `Referrer-Policy`), siguiendo la guía de CSP de la doc de Next; hoy el sitio no manda ninguna CSP.
8. [x] Editor con Tiptap (adelantado, pedido por el usuario): texto enriquecido sin escribir `#` ni `**`. Se mantienen Yjs, Hocuspocus, la API y el guardado.
   (Subpasos reorganizados para que la app funcione después de cada commit.)
   1. [x] Conversión de documentos: módulo `sync/convert.js` (agrega el árbol de Tiptap y deja el texto viejo intacto), script `npm run convert` (prueba sin cambios por defecto; `--apply` hace copia de seguridad en `sync/backups/` y se niega si el sync está prendido) y `GET /documents` protegido en la API.
   2. [x] Editor Tiptap colaborativo (reemplaza CodeMirror): StarterKit (`undoRedo: false`), Collaboration con el `Y.Doc` del provider, CollaborationCaret con nombre y color, placeholder, diseño de hoja, indicador del 5.9. Correr la conversión real.
   3. [x] Barra de herramientas: negrita, cursiva, H1, H2, listas, cita y código; estado activo, atajos, tooltips, accesible (`role="toolbar"`, `aria-pressed`) y adaptable a celular.
   4. [x] Revisión: pruebas, linters, notas.
   Más adelante: título del documento y barra de estado.
9. [x] Estado de la conexión (hallazgo del usuario): si el navegador no se conecta al sync, hoy se puede escribir sin ningún aviso y, si se recarga antes de reconectar, el texto se pierde.
   - Estado real con los eventos del `HocuspocusProvider` 4.10.0 (verificados en sus tipos): `onStatus` (`connecting` / `connected` / `disconnected`), `onSynced` (documento cargado) y `onUnsyncedChanges` / `unsyncedChanges` (cambios que todavía no llegaron al servidor).
   - Indicador propio en la barra ("Conectando…", "Guardado", "Guardando…", "Sin conexión"), separado del punto de color de cada usuario (ese punto es el color del cursor, no la conexión).
   - Sin conexión: aviso claro de que los cambios se envían al reconectar y aviso del navegador (`beforeunload`) si se intenta cerrar o recargar con cambios sin enviar. Se sigue pudiendo escribir (Yjs junta los cambios al reconectar).
   - `y-indexeddb`: decidido no usarlo por ahora (ver registro de decisiones).
   - En el 5.5 se suma `onAuthenticationFailed` ("sin permiso").
   - Prueba: apagar el sync, escribir, ver el aviso, intentar recargar, prender el sync y ver que todo se sincroniza.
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
- 2026-12-11: (Reemplazada por la decisión de Tiptap, más abajo.) Editor tipo documento: `@codemirror/lang-markdown` 6.5.3 con `base: markdownLanguage` (GFM). Estilo propio con `HighlightStyle.define` (títulos más grandes, marcas en gris). Se reemplazó `basicSetup` (pensado para código) por extensiones elegidas a mano; se quitó el paquete `codemirror`, que quedó sin uso. `@codemirror/language`, `@codemirror/commands` y `@lezer/highlight` pasan a ser dependencias directas porque se importan.
- 2026-12-11: Deshacer con colaboración: el historial de CodeMirror (`history()` de `basicSetup`) también registraba los cambios remotos, así que Ctrl+Z podía borrar texto de otra persona. Ahora Ctrl+Z / Ctrl+Y usan `yUndoManagerKeymap` (el `Y.UndoManager` de `yCollab`), que solo deshace los cambios propios.
- 2026-12-11: El editor pasa de CodeMirror (editor de código) a Tiptap 3 (texto enriquecido sobre ProseMirror), para dar formato sin escribir Markdown. Paquetes verificados en la doc oficial y en npm, todos MIT: `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-collaboration`, `@tiptap/extension-collaboration-caret` y `@tiptap/y-tiptap`. No se usa `y-websocket` (ya tenemos `@hocuspocus/provider`) ni el servicio "Tiptap Collaboration" (su servidor en la nube; usamos nuestro propio Hocuspocus). El contenido pasa de `Y.Text` ("codemirror") a `Y.XmlFragment` (árbol de párrafos y títulos); los documentos viejos no son compatibles: se convierten al formato nuevo en vez de borrarlos. La API y la tabla no cambian porque guardan bytes de Yjs sin mirar el contenido. Se mantiene la lección del deshacer: `undoRedo: false` en StarterKit para usar el deshacer de Yjs.
- 2026-12-11: Login (5.4): OAuth con GitHub implementado en la API (FastAPI), sin librería de terceros para el flujo (3 pedidos HTTP fáciles de explicar). Descartados: email y contraseña (guardar hashes, recuperar contraseña, verificar emails y frenar fuerza bruta es mucho riesgo para un proyecto de práctica) y servicios externos (más rápidos, pero se aprende y se explica menos, y agregan un proveedor más). Modo invitado: sin login se sigue editando con identidad de animal (para que un reclutador entre con el link). Seguridad: `state` aleatorio + PKCE S256 (verificado en la doc de GitHub); sin scopes (solo perfil público); el token de GitHub no se guarda. Sesión propia: token aleatorio en cookie `HttpOnly`, `SameSite=Lax`, `Secure` en producción, 7 días; en la base solo se guarda su hash SHA-256; cerrar sesión borra la fila (revocación real). El navegador habla con la API a través de un rewrite de Next (mismo origen: sin CORS); solo se expone `/api/auth/*`. Para el 5.5, la API emitirá un token corto firmado (JWT) que el sync verificará en `onAuthenticate`. Secretos (`GITHUB_CLIENT_SECRET`) solo en `api/.env`.
- 2026-12-11: Rewrite de Next `/api/auth/:path*` → `${API_URL}/auth/:path*` (`API_URL` por defecto `http://127.0.0.1:8000`, no es secreto). Probado: `/api/health`, `/api/documents/...` y rutas con `..` dan 404 (no llegan a la API). Rutas de login en `api/auth.py` (`APIRouter` con prefijo `/auth`); las respuestas que dependen del usuario llevan `Cache-Control: no-store`. Ojo: `frontend/.gitignore` ignora `.env*` (incluido `.env.example`); si el frontend necesita uno, agregar `!.env.example`.
- 2026-12-11: Usuarios y sesiones (5.4.2): tablas `users` (id interno + `github_id` único, porque el login de GitHub puede cambiar) y `sessions` (`token_hash` SHA-256 como clave, `user_id` con `ON DELETE CASCADE`, `expires_at`). Token de sesión con `secrets.token_urlsafe(32)` (256 bits). Vencimiento calculado por PostgreSQL (`now() + 7 días`) para tener una sola fuente de la hora. Las sesiones vencidas se borran al arrancar la API. Pruebas con pytest 9.2.0 (`api/tests/`): usan la base de desarrollo pero solo usuarios con `github_id` negativo, que se borran al terminar; `documents` no se toca.
- 2026-12-11: Desde el 5.4: un commit chico por subpaso terminado y probado (sin push); el push se hace al terminar el paso completo.
- 2026-12-11: Flujo OAuth (5.4.4) en `api/oauth.py` (funciones puras + pedidos a GitHub con httpx 0.29.0, ahora dependencia directa) y `api/auth.py` (rutas). `state` y `code_verifier` en cookies temporales `HttpOnly` de 10 minutos, de un solo uso. Respuesta de GitHub validada antes de guardarla. `next` validado contra open redirect (solo rutas propias). Al iniciar sesión se cierra la sesión anterior (fijación de sesión). Logout exige `Origin` igual a `APP_URL` (además de SameSite). `github_client_secret` es `SecretStr`. `Secure` en las cookies cuando `APP_URL` es HTTPS. Si algo falla, vuelve a `/?login=error`.
- 2026-12-11: Incidente: una prueba fallida mostró el `GITHUB_CLIENT_SECRET` real en la salida de pytest, porque el GitHub simulado guardaba todos los argumentos. Corrección: las pruebas nunca guardan el secreto (solo si era correcto, True/False); se verificó que el secreto no quedó en ningún archivo del proyecto; se le pidió al usuario rotarlo en GitHub. Regla: no guardar secretos en datos que una herramienta pueda mostrar.
- 2026-12-11: GitHub agrega `iss=https://github.com/login/oauth` al callback (identificación del emisor, RFC 9207). Hoy se ignora; validarlo es una mejora posible para la revisión (5.7).
- 2026-12-11: Aviso de DevTools "CSP blocks the use of eval": no viene de nuestro sitio (no manda CSP: verificado en `/`, `/doc/...` y `/api/auth/me`). Viene de la CSP de GitHub (su `script-src` no permite `eval`) en la página de autorización, donde algún script (por ejemplo, una extensión del navegador) intentó usar `eval`. No requiere cambios. No se agrega `unsafe-eval` en ningún lado.
- 2026-12-11: Frontend del login (5.4.5): `AuthProvider` (contexto de React) pregunta una vez a `/api/auth/me` y comparte el estado (`loading` / `guest` / `user`) con la barra y el editor. `UserMenu`: invitado → link común `<a>` "Ingresar con GitHub" (no `<Link>`, porque sale de la app); con sesión → avatar (componente `Avatar` de shadcn, con inicial si la imagen no carga), nombre y "Cerrar sesión" (POST). La ruta de vuelta se completa en el clic (`window.location.pathname`) para no usar `usePathname`, que con Cache Components exige `<Suspense>`. La respuesta de `/api/auth/me` se valida en el navegador. Con sesión, el nombre de GitHub reemplaza al animal en cursores y lista (se actualiza sin reconectar); el color sigue siendo el local. Si la API vuelve con `?login=error`, se muestra un aviso y se limpia la URL. Para la CSP del 5.7: `img-src` tiene que permitir `avatars.githubusercontent.com`.
- 2026-12-11: Hallazgo del usuario: sin conexión al sync no hay ningún aviso y se puede perder texto al recargar. Se agrega el paso 5.9 (estado de la conexión) y se propone hacerlo antes del 5.8: es un riesgo de pérdida de datos, es chico y la lógica (eventos del provider) sigue igual con Tiptap.
- 2026-12-11: Revisión del login (5.4.6). Cubierto por pruebas: login correcto, state equivocado, callback sin cookies, cancelación en GitHub, code rechazado, open redirect, sesión anterior reemplazada, invitado, cookie alterada, sesión vencida, logout real y logout desde otro origen. Pendientes anotados para el 5.7 (no son fallas actuales): validar `iss` en el callback, límite de pedidos (rate limit) en `/auth/*`, limpiar sesiones vencidas también mientras la API corre (hoy solo al arrancar), y la CSP con `img-src` para los avatares.
- 2026-12-11: Estado de la conexión (5.9): lógica pura en `frontend/app/lib/connection.ts` (`trackConnection` acumula los eventos `onStatus`, `onSynced` y `onUnsyncedChanges` del provider; `connectionStateOf` decide qué mostrar). Tras un corte, mientras el provider reintenta, sigue "Sin conexión" para no parpadear. "Guardado" significa que el servidor de sync confirmó los cambios (la API los escribe en PostgreSQL con su espera de 2 a 10 s). Indicador en la barra sin región live (cambia muy seguido: sería ruido); el aviso sin conexión usa `role="alert"` (riesgo de pérdida de datos, según la guía de accesibilidad consultada). `beforeunload` solo mientras hay cambios sin confirmar (tenerlo siempre impide el bfcache). Texto del aviso en el color principal y rojo solo en icono y borde: el rojo sobre rojo claro daba 3.99:1 en modo claro (AA pide 4.5:1). `onUnsyncedChanges` no figura en la página de eventos de la doc, pero sí en los tipos y el código de `@hocuspocus/provider` 4.10.0.
- 2026-12-11: `y-indexeddb` (copia local del documento en el navegador): no se agrega por ahora. Motivos: el aviso sin conexión + `beforeunload` ya cubren el riesgo real (perder lo escrito al recargar sin conexión); una copia local quedaría guardada en computadoras compartidas incluso después de cerrar sesión; y con permisos (5.5) una copia local podría seguir mostrando documentos a los que ya no se tiene acceso. Se reconsidera si se quiere un "modo sin conexión" de verdad.
- 2026-12-11: Conversión CodeMirror → Tiptap (5.8.1): se hace en el servidor con un script (`sync/scripts/convert-documents.js`), no en el navegador, para convertir todos los documentos una sola vez y de forma controlada. No es destructiva: agrega el `Y.XmlFragment` "default" y deja el `Y.Text` "codemirror" dentro del mismo documento; además guarda los bytes originales en `sync/backups/` (ignorado por Git). Es idempotente (solo convierte si el árbol está vacío). Se niega a aplicar si el sync está prendido, porque un documento abierto en memoria pisaría la conversión al guardarse. Convierte `#` y `##` en títulos; el resto queda como párrafos con el texto tal cual (marcas como `**` incluidas). Se agregó `GET /documents` (lista de nombres, protegida con `X-API-Secret`; no pasa por el rewrite de Next). Pruebas del sync con `node:test` (sin dependencias nuevas): `npm test` en `sync/`. `yjs` 13.6.33 pasa a dependencia directa del sync.
- 2026-12-11: Editor Tiptap (5.8.2): `@tiptap/react`, `@tiptap/pm`, `@tiptap/core`, `@tiptap/starter-kit`, `@tiptap/extensions` (Placeholder), `@tiptap/extension-collaboration` y `@tiptap/extension-collaboration-caret` 3.35.2, y `@tiptap/y-tiptap` 3.3.2 (todos MIT). Se quitaron CodeMirror, `@lezer/highlight` y `y-codemirror.next`. `Editor.tsx` maneja la conexión (provider, awareness, estado del 5.9) y `DocumentEditor.tsx` dibuja Tiptap con `useEditor` (`immediatelyRender: false`, como pide la doc para Next). StarterKit con `undoRedo: false` (el deshacer lo da Collaboration/Yjs) y títulos 1 y 2. Cursores propios (`render` / `selectionRender`): el color de otros clientes se valida (`isHexColor`) y el nombre va como texto, nunca HTML; la etiqueta usa negro o blanco según el contraste (los 8 colores pasan AA; antes, con CodeMirror, verde/verde azulado/cian tenían texto blanco a 3.3–3.7:1). Estilos de la hoja en `globals.css` con variables del tema.
- 2026-12-11: Conversión real aplicada con el sync apagado: 4 documentos convertidos, copia de los bytes originales en `sync/backups/`. Verificados contra el esquema real de Tiptap (`getSchema` + `node.check()`): los 4 tienen el mismo texto que el original; los otros 4 estaban vacíos (Tiptap los arranca con un párrafo vacío, igual que un documento nuevo). Un documento convertido se abrió por el sync real con sus bloques.
- 2026-12-11: Barra de formato (5.8.3): `Toolbar` de Base UI 1.9.0 (navegación con flechas y un solo punto de tabulación, en todos los navegadores; el `focusgroup` nativo solo existe en Chrome/Edge 150+) + `Toggle` y `Tooltip` de shadcn (agregados con `shadcn@4.24.1 add`). Los botones (negrita, cursiva, código, títulos 1 y 2, listas, cita) salen de una lista en `lib/formatting.ts`, con los mismos atajos que ya trae Tiptap (una prueba verifica que existan). Accesibilidad según la guía "toolbar" de modern-web-guidance: `role="toolbar"` con `aria-label` y `aria-controls`, grupos con nombre y separadores, `aria-pressed` (lo pone Toggle), `aria-label` fijo, `aria-keyshortcuts` e iconos `aria-hidden`. El tooltip de Base UI es solo visual (no agrega `aria-describedby`): correcto, porque repite el nombre. Inicio/Fin agregados a mano (Base UI no los activa en Toolbar). Activo = fondo ámbar; en modo oscuro da 2.45:1 contra la hoja, así que se suma un borde claro interior (WCAG pide 3:1). En pantallas táctiles los botones pasan de 32 a 40 px y la barra se desplaza de costado si no entra.
- 2026-12-11: Revisión del 5.8 (5.8.4). Hallazgo: `CollaborationCaret` escribe en awareness el `user` que recibió al crearse; si el nombre de GitHub o el color libre cambiaban justo antes de montar el editor, los demás veían la identidad vieja. Arreglo: la sesión pasa `getUser()` (identidad actual) en vez de un valor fijo, y `onCreate` vuelve a aplicarla con `updateUser`. Prueba que reproduce el problema y verifica el arreglo con Tiptap y awareness reales. El indicador del 5.9 sigue igual (la prueba de corte y reconexión pasa 10/10): el provider no cambió.
