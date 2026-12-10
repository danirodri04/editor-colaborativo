@PLAN.md

## Comandos
- Frontend: `cd frontend && npm run dev` (http://localhost:3000)
- Revisión de código: `cd frontend && npm run lint`
- Servidor de sync: `cd sync && node index.js` (ws://127.0.0.1:1234)
- API: `cd api; .\.venv\Scripts\Activate.ps1; fastapi dev main.py` (PowerShell) (http://127.0.0.1:8000, docs en /docs)

## Estructura
- `frontend/`: Next.js (App Router, sin `src`, páginas en `frontend/app`)
- `sync/`: servidor Hocuspocus (Node.js) para la colaboración en tiempo real
- `api/`: FastAPI (Python 3.14, entorno virtual en `api/.venv`)
- `repaso/`: solo ejercicios, no tocar

## Al terminar cada tarea
- Actualizar "Estado actual" y "Registro de decisiones" en `PLAN.md`.

## Cómo trabajamos
- El código lo escribo yo. No modifiques archivos de código salvo que te lo pida explícitamente.
- Explicá qué hacer, dónde y por qué, con modelos de código fáciles de leer.
- Cuando termine una tarea, revisá mi código y corré `npm run lint`.
- Podés actualizar `PLAN.md` y `CLAUDE.md` sin pedir permiso.
- No hagas commit ni push sin que te lo pida.

## Idioma
- Respondé siempre en español argentino (no lunfardo), con tono profesional y directo.