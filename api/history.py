"""Rutas del historial para el navegador (paso 5.6).

Llegan a través de Next.js (`/api/history/*` → `/history/*`), como las de login.
Leer el historial tiene la misma regla que abrir el documento: solo personas de la empresa
dueña del documento (etapa 7). Crear versiones no se hace acá: lo hace el sync (ruta interna).

Las rutas son funciones comunes (no async): FastAPI las corre en otro hilo, así las consultas
a la base no frenan al resto de la API.
"""

from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException, Path, Response

import versions
from organizations import document_belongs_to, organization_for
from sessions import get_session_user
from ws_tokens import is_valid_document_name

router = APIRouter(prefix="/history", tags=["history"])

DocumentName = Annotated[str, Path(max_length=64)]


SessionCookie = Annotated[str | None, Cookie()]


def check_access(name: str, session: str | None) -> None:
    """Corta el pedido si el nombre es inválido o el documento no es de la empresa de quien
    pregunta. Otra empresa recibe 404, igual que si el documento no existiera."""
    if not is_valid_document_name(name):
        raise HTTPException(status_code=400, detail="Nombre de documento inválido")
    organization_id = organization_for(get_session_user(session))
    if organization_id is None:
        raise HTTPException(status_code=401, detail="Iniciá sesión")
    if not document_belongs_to(name, organization_id):
        raise HTTPException(status_code=404, detail="Documento no encontrado")


@router.get("/{name}")
def read_versions(name: DocumentName, response: Response, session: SessionCookie = None) -> list:
    check_access(name, session)
    response.headers["Cache-Control"] = "no-store"  # cambia con cada versión nueva
    return versions.list_versions(name)


@router.get("/{name}/{version_id}")
def read_version(
    name: DocumentName, version_id: Annotated[int, Path(gt=0)], session: SessionCookie = None
) -> Response:
    check_access(name, session)
    content = versions.get_version_content(name, version_id)
    if content is None:
        raise HTTPException(status_code=404, detail="Versión no encontrada")
    # Una versión no cambia nunca: se puede guardar en caché del navegador.
    return Response(
        content=content,
        media_type="application/octet-stream",
        headers={"Cache-Control": "private, max-age=3600"},
    )
