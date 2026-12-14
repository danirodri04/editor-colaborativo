"""Administración de usuarios de una empresa (paso 7.3).

Rutas para el administrador de cada empresa (el navegador llega por `/api/org/*`):
- GET  /org/users                     → usuarios de su empresa.
- POST /org/users                     → crea un usuario (la contraseña la escribe el admin).
- POST /org/users/{id}/deactivate     → lo da de baja y cierra sus sesiones.
- POST /org/users/{id}/password       → le pone una contraseña nueva y cierra sus sesiones.
- GET  /org/documents                 → documentos de la empresa ("Mis documentos", paso 7.4).
- POST /org/documents                 → crea un documento vacío de la empresa y da su nombre.
- GET  /org/documents/{name}          → si se puede abrir: 200 (es de tu empresa), 403 (es de
                                        otra empresa) o 404 (no existe).
Las tres de documentos las puede usar cualquier usuario de la empresa.

Controles, en este orden: solo existen en modo empresa (404 en portfolio), hace falta sesión
(401) de un administrador (403), los pedidos que cambian algo tienen que venir de nuestra página
(Origin, 403), y todo se limita a la empresa del administrador: un id de otra empresa responde
404, igual que uno que no existe.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field

import org_users
from auth import check_same_origin, no_store, require_mode
from organizations import create_document, document_access, list_documents
from passwords import MAX_PASSWORD_LENGTH
from sessions import get_session_user
from users import User
from ws_tokens import is_valid_document_name

router = APIRouter(prefix="/org", tags=["administración"])

NOT_FOUND = HTTPException(status_code=404, detail="Usuario no encontrado")


def current_member(session: Annotated[str | None, Cookie()] = None) -> User:
    require_mode("empresa")
    user = get_session_user(session)
    if user is None:
        raise HTTPException(status_code=401, detail="Iniciá sesión")
    return user


def current_admin(user: Annotated[User, Depends(current_member)]) -> User:
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="Solo para administradores")
    return user


Member = Annotated[User, Depends(current_member)]
Admin = Annotated[User, Depends(current_admin)]


class NewUser(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    name: str | None = Field(default=None, max_length=org_users.MAX_NAME_LENGTH)
    password: str = Field(min_length=1, max_length=MAX_PASSWORD_LENGTH)
    role: Literal["admin", "member"] = "member"


class NewPassword(BaseModel):
    password: str = Field(min_length=1, max_length=MAX_PASSWORD_LENGTH)


@router.get("/users")
def list_users(admin: Admin, response: Response) -> list[dict]:
    no_store(response)
    return [
        {
            "id": user.id,
            "username": user.username,
            "name": user.name,
            "role": user.role,
            "is_active": user.is_active,
            "is_locked": user.is_locked,
            "is_self": user.id == admin.id,
        }
        for user in org_users.list_users(admin.organization_id)
    ]


@router.post("/users", status_code=201)
def create_user(admin: Admin, request: Request, data: NewUser) -> dict:
    check_same_origin(request)
    try:
        user_id = org_users.create_user(
            admin.organization_id, data.username, data.name, data.password, data.role
        )
    except org_users.InvalidData as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    return {"id": user_id}


@router.post("/users/{user_id}/deactivate", status_code=204)
def deactivate_user(admin: Admin, request: Request, user_id: int) -> None:
    check_same_origin(request)
    if user_id == admin.id:
        # Así una empresa nunca se queda sin el administrador que está usando la pantalla.
        raise HTTPException(status_code=400, detail="No podés darte de baja a vos mismo.")
    if not org_users.deactivate_user(admin.organization_id, user_id):
        raise NOT_FOUND


@router.post("/users/{user_id}/password", status_code=204)
def reset_password(admin: Admin, request: Request, user_id: int, data: NewPassword) -> None:
    check_same_origin(request)
    try:
        changed = org_users.reset_password(admin.organization_id, user_id, data.password)
    except org_users.InvalidData as error:
        raise HTTPException(status_code=400, detail=str(error)) from error
    if not changed:
        raise NOT_FOUND


@router.get("/documents")
def list_company_documents(user: Member, response: Response) -> list[dict]:
    # Siempre la empresa de la sesión: el navegador no puede pedir la lista de otra.
    no_store(response)
    return [
        {"name": name, "title": title or None, "updated_at": updated_at.isoformat()}
        for name, title, updated_at in list_documents(user.organization_id)
    ]


@router.post("/documents", status_code=201)
def create_company_document(user: Member, request: Request) -> dict:
    check_same_origin(request)
    return {"name": create_document(user.organization_id)}


@router.get("/documents/{name}")
def check_document_access(user: Member, response: Response, name: str) -> dict:
    """La página del documento pregunta esto antes de conectarse al sync."""
    no_store(response)
    if not is_valid_document_name(name):
        raise HTTPException(status_code=404, detail="Documento no encontrado")
    access = document_access(name, user.organization_id)
    if access == "missing":
        raise HTTPException(status_code=404, detail="Documento no encontrado")
    if access == "other":
        raise HTTPException(status_code=403, detail="No tenés acceso a este documento")
    return {"name": name}
