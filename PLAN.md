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

- Etapa 1 (base frontend): hecha.
- Frontend creado con create-next-app, opción "recommended defaults": TypeScript, ESLint, Tailwind, App Router, sin carpeta `src`.
- Las páginas viven en `frontend/app` (el plan original decía `src/app`; esto reemplaza esa ruta).
- `repaso/` es solo de ejercicios de JavaScript, no es parte del producto.
- Próximo paso: reemplazar `app/page.tsx` por una página mínima escrita a mano, y crear el repo público del editor en GitHub.
- Repo público publicado en github.com/danirodri04/editor-colaborativo.
- Etapa 2 hecha (editor CodeMirror funcionando, sin colaboración todavía). En "Registro de decisiones": CodeMirror instalado como codemirror, @codemirror/state y @codemirror/view, componente en frontend/app/components/Editor.tsx.
## Registro de decisiones

- 2026-12-10: se descartó `src/`; se usan los valores por defecto de Next.js.