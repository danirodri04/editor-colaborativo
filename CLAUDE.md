@PLAN.md

## Comandos
- Frontend: `cd frontend && npm run dev` (http://localhost:3000)
- Revisión de código: `cd frontend && npm run lint`
- Servidor de sync: `cd sync && node index.js` (ws://127.0.0.1:1234)

## Estructura
- `frontend/`: Next.js (App Router, sin `src`, páginas en `frontend/app`)
- `sync/`: servidor Hocuspocus (Node.js) para la colaboración en tiempo real
- `api/`: todavía no existe
- `repaso/`: solo ejercicios, no tocar

## Al terminar cada tarea
- Actualizar "Estado actual" y "Registro de decisiones" en `PLAN.md`.