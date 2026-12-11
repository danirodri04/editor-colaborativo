"""Login con GitHub (paso 5.4).

El navegador llega a estas rutas a través de Next.js (`/api/auth/*` → `/auth/*`),
así que para el navegador son del mismo sitio que la página: no hace falta CORS.
"""

from fastapi import APIRouter, Response

router = APIRouter(prefix="/auth", tags=["auth"])


@router.get("/me")
def read_current_user(response: Response):
    # La respuesta depende de quién pregunta: que nadie (navegador ni proxy) la guarde en caché.
    response.headers["Cache-Control"] = "no-store"
    # Paso 5.4.1: todavía no hay sesiones, así que todos son invitados.
    return {"authenticated": False, "user": None}
