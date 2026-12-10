# Collaborative Editor

A real-time collaborative editor: several people edit the same document at once, with live cursors and conflict-free syncing.

**Status:** in development. Stage 1 done (Next.js frontend base).

## Planned stack

- Frontend: Next.js, TypeScript, Tailwind CSS, shadcn/ui
- Editor: CodeMirror 6
- Real-time sync: Yjs (CRDT) with a Hocuspocus server
- API: FastAPI and PostgreSQL

## Run the frontend locally

    cd frontend
    npm install
    npm run dev

Then open http://localhost:3000.

---

# Editor colaborativo

Un editor colaborativo en tiempo real: varias personas editan el mismo documento a la vez, con cursores en vivo y sincronización sin conflictos.

**Estado:** en desarrollo. Etapa 1 terminada (base del frontend con Next.js).

## Stack previsto

- Frontend: Next.js, TypeScript, Tailwind CSS, shadcn/ui
- Editor: CodeMirror 6
- Sincronización en tiempo real: Yjs (CRDT) con un servidor Hocuspocus
- API: FastAPI y PostgreSQL

## Ejecutar el frontend en local

    cd frontend
    npm install
    npm run dev

Luego abrí http://localhost:3000.
