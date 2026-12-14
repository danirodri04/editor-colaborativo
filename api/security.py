import secrets
from typing import Annotated

from fastapi import Header, HTTPException, Request

from config import settings


def verify_api_secret(x_api_secret: Annotated[str | None, Header()] = None) -> None:
    """Rechaza el pedido si no trae el header X-API-Secret con la clave correcta."""
    if x_api_secret is None or not secrets.compare_digest(
        x_api_secret.encode(), settings.api_secret.encode()
    ):
        raise HTTPException(status_code=401, detail="Clave de API inválida o ausente")


def require_same_origin(request: Request) -> None:
    """Defensa extra contra CSRF (además de SameSite) en los POST que cambian algo: el pedido
    tiene que venir de nuestra propia página. Los navegadores siempre mandan Origin en un POST."""
    if request.headers.get("origin") != settings.app_url:
        raise HTTPException(status_code=403, detail="Origen no permitido")
