"""Rutas para el navegador sobre documentos (pasan por el rewrite /api/doc de Next).

- POST /doc         → crea un documento nuevo y devuelve su nombre (lo elige el servidor).
- GET  /doc/{name}  → 200 si existe, 404 si no. La página lo pregunta antes de conectarse al
                      sync, así un link viejo o mal copiado muestra "No encontramos este
                      documento" en vez de abrir (y crear) uno vacío.

Se llama /doc y no /docs porque /docs es la documentación automática de FastAPI.
Crear no pide sesión: en el modo de siempre los invitados también crean documentos.
"""

from fastapi import APIRouter, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool

from auth import no_store
from database import create_document, document_exists
from security import require_same_origin
from ws_tokens import is_valid_document_name

router = APIRouter(prefix="/doc", tags=["doc"])


@router.post("", status_code=201)
async def create(request: Request, response: Response) -> dict:
    # Solo desde nuestra página: otro sitio no puede crear documentos a nombre del visitante.
    require_same_origin(request)
    no_store(response)
    return {"name": await run_in_threadpool(create_document)}


@router.get("/{name}")
async def read(name: str, response: Response) -> dict:
    no_store(response)
    if not is_valid_document_name(name) or not await run_in_threadpool(document_exists, name):
        raise HTTPException(status_code=404, detail="Documento no encontrado")
    return {"name": name}
