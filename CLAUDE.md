@PLAN.md

## Comandos
- Frontend: `cd frontend && npm run dev` (http://localhost:3000)
- Revisión de código: `cd frontend && npm run lint`; API: `cd api` + entorno activo → `ruff check .` y `ruff format --check .`
- Dependencias de desarrollo de la API: `pip install -r requirements-dev.txt` (incluye ruff y pytest)
- Pruebas de la API: `cd api` + entorno activo → `pytest` (usa la base de desarrollo; solo crea y borra usuarios de prueba con `github_id` negativo y versiones de documentos `pytest-...`; nunca toca la tabla `documents`)
- Activar el entorno de la API: PowerShell `.\.venv\Scripts\Activate.ps1` · Git Bash `source .venv/Scripts/activate`
- Servidor de sync: `cd sync && npm start` (ws://127.0.0.1:1234). Lee `sync/.env`; con `node index.js` solo, falla por falta de variables.
- API: `cd api; .\.venv\Scripts\Activate.ps1; fastapi dev main.py` (PowerShell) (http://127.0.0.1:8000, docs en /docs)

- Docker (alternativa a las tres terminales): `.env` en la raíz (plantilla `.env.example`) → `docker compose up -d --build` (http://localhost:3000). Usa otra base, distinta de la de desarrollo. Para probarlo sin cortar el desarrollo: un proyecto aparte (`-p editor-prueba`) con `FRONTEND_PORT`/`SYNC_PORT` distintos y `down -v` al final.
- La versión para empresas está en la rama `empresa` (abandonada el 2026-12-14); `main` es el modo de siempre (GitHub + invitados).

## Estructura
- `frontend/`: Next.js (App Router, sin `src`, páginas en `frontend/app`)
- `sync/`: servidor Hocuspocus (Node.js) para la colaboración en tiempo real
- `api/`: FastAPI (Python 3.14, entorno virtual en `api/.venv`)
- `repaso/`: solo ejercicios, no tocar

## Al terminar cada tarea
- Actualizar "Estado actual" y "Registro de decisiones" en `PLAN.md`.

## Cómo trabajamos
- Desde 2026-12-11: Claude escribe el código y corre las pruebas necesarias (antes lo escribía el usuario).
- Siempre explicá qué se hace, dónde y por qué, con código fácil de leer: el objetivo es aprender y estar listo para entrevistas.
- Al terminar cada paso, sumá los conceptos nuevos a `APRENDIZAJE.md` (archivo local de estudio, no se sube a GitHub).
- Revisá el código y corré los linters: `npm run lint` en `frontend/` (y `ruff` en `api/` cuando esté instalado).
- Podés actualizar `PLAN.md` y `CLAUDE.md` sin pedir permiso.
- No hagas commit ni push sin que te lo pida. Excepción acordada (desde el 5.4): al terminar y probar cada subpaso, hacer un commit chico con mensaje descriptivo, sin push; el push se hace al terminar el paso completo.
- Mensajes de commit: título en inglés (imperativo, corto) y cuerpo con el resumen en inglés más una versión en español que empiece con `ES:`. No reescribir commits ya subidos.

## Idioma
- Respondé siempre en español argentino (no lunfardo), con tono profesional y directo.