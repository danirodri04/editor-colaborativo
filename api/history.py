"""Rutas del historial para el navegador (paso 5.6).

Llegan a través de Next.js (`/api/history/*` → `/history/*`), como las de login.
Leer el historial es igual que leer el documento: alcanza con tener el link (el mismo criterio
que para editar). Crear versiones no se hace acá: lo hace el sync (ruta interna).
"""

from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Response
from fastapi.concurrency import run_in_threadpool

import versions
from ws_tokens import is_valid_document_name

router = APIRouter(prefix="/history", tags=["history"])

DocumentName = Annotated[str, Path(max_length=64)]


def check_document_name(name: str) -> None:
    if not is_valid_document_name(name):
        raise HTTPException(status_code=400, detail="Nombre de documento inválido")


@router.get("/{name}")
async def read_versions(name: DocumentName, response: Response) -> list[dict]:
    check_document_name(name)
    response.headers["Cache-Control"] = "no-store"  # cambia con cada versión nueva
    return await run_in_threadpool(versions.list_versions, name)


@router.get("/{name}/{version_id}")
async def read_version(name: DocumentName, version_id: Annotated[int, Path(gt=0)]) -> Response:
    check_document_name(name)
    content = await run_in_threadpool(versions.get_version_content, name, version_id)
    if content is None:
        raise HTTPException(status_code=404, detail="Versión no encontrada")
    # Una versión no cambia nunca: se puede guardar en caché del navegador.
    return Response(
        content=content,
        media_type="application/octet-stream",
        headers={"Cache-Control": "private, max-age=3600"},
    )
