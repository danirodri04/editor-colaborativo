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

## Estado actual
- Etapa 1 (base del frontend): hecha.
- Etapa 2 (editor CodeMirror): hecha. Componente en `frontend/app/components/Editor.tsx`.
- Etapa 3 (colaboración): funcionando. Dos pestañas editan el mismo documento en tiempo real,
con cursores de otros usuarios y sin conflictos de edición.
- Servidor de sincronización Hocuspocus en `sync/` (puerto 1234).
- Todavía no hay guardado: si se cierran todas las pestañas, el texto se pierde.
- Pendiente: color distinto por usuario (hoy es fijo) y nombre de documento fijo ("documento-de-prueba").
- Próximo paso: etapa 4, guardar los documentos (FastAPI + PostgreSQL).
## Registro de decisiones

- 2026-12-10: se descartó `src/`; se usan los valores por defecto de Next.js.
- 2026-12-10: CodeMirror 6 instalado como `codemirror`, `@codemirror/state` y `@codemirror/view`.
- 2026-12-10: Colaboración con `yjs`, `@hocuspocus/provider` y `y-codemirror.next` en el frontend,
y `@hocuspocus/server` en `sync/`.
- 2026-12-10: Se usa `y-codemirror.next` (estable, Yjs v13) y no los paquetes `@y/*`, que son la línea inestable.
- 2026-12-10: `sync/` usa `"type": "module"` en su `package.json` y tiene su propio `.gitignore` para `node_modules/`.