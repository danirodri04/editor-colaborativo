@PLAN.md

## Comandos
- Frontend: `cd frontend && npm run dev` (http://localhost:3000)
- Revisión de código: `cd frontend && npm run lint`; API: `cd api` + entorno activo → `ruff check .` y `ruff format --check .`
- Dependencias de desarrollo de la API: `pip install -r requirements-dev.txt` (incluye ruff y pytest)
- Pruebas de la API: `cd api` + entorno activo → `pytest` (usa la base de desarrollo; solo crea y borra datos de prueba: usuarios con `github_id` negativo y documentos, versiones y empresas cuyo nombre empieza con `pytest-`; nunca toca otros datos)
- Activar el entorno de la API: PowerShell `.\.venv\Scripts\Activate.ps1` · Git Bash `source .venv/Scripts/activate`
- Servidor de sync: `cd sync && npm start` (ws://127.0.0.1:1234). Lee `sync/.env`; con `node index.js` solo, falla por falta de variables.
- API: `cd api; .\.venv\Scripts\Activate.ps1; fastapi dev main.py` (PowerShell) (http://127.0.0.1:8000, docs en /docs)
- Modo empresa: `APP_MODE=empresa` en `api/.env` (o en la variable de entorno). Crear una empresa y su administrador: `cd api` + entorno activo → `python manage.py crear-empresa "Nombre" --admin usuario` (pide la contraseña; nunca se muestra).

- Instalación con Docker (servidor de la empresa): ver `docs/instalacion.md` (`docker compose up -d --build` con `.env` en la raíz). Para probar sin tocar nada real: `docker compose -p editor-prueba --env-file <archivo de prueba> ...` y al final `down -v`. El ejecutable `docker` está en `C:\Users\elpol\AppData\Local\Programs\DockerDesktop\resources\bin`.

## Estructura
- `frontend/`: Next.js (App Router, sin `src`, páginas en `frontend/app`)
- `sync/`: servidor Hocuspocus (Node.js) para la colaboración en tiempo real
- `api/`: FastAPI (Python 3.14, entorno virtual en `api/.venv`)
- `deploy/`: Caddyfile y scripts de backup/restauración; `compose.yaml` y `.env.example` en la raíz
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