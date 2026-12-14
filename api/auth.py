"""Login (paso 5.4: GitHub; paso 7.2: usuario y contraseña).

El navegador llega a estas rutas a través de Next.js (`/api/auth/*` → `/auth/*`),
así que para el navegador son del mismo sitio que la página: no hace falta CORS.

Flujo:
1. /auth/github/login    → guarda state y verifier en cookies temporales y manda a GitHub.
2. GitHub                → el usuario acepta y vuelve a /auth/github/callback con un code.
3. /auth/github/callback → controla el state, canjea el code, lee el perfil, guarda el usuario,
                           crea la sesión (cookie) y vuelve a la página donde estaba.
4. /auth/me              → dice quién soy (o invitado).
5. /auth/logout (POST)   → borra la sesión de la base y la cookie.
6. /auth/ws-token        → token corto para conectarse al sync, solo para documentos de la
                           empresa de quien lo pide (etapa 7).
7. /auth/login (POST)    → usuario y contraseña (solo con APP_MODE=empresa, paso 7.2).

Con APP_MODE=empresa no hay invitados ni GitHub: las rutas de GitHub responden 404.
Con APP_MODE=portfolio no existe /auth/login: todo sigue como antes.
"""

import logging
import secrets
from typing import Annotated
from urllib.parse import quote, unquote

from fastapi import APIRouter, Cookie, HTTPException, Query, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field

import oauth
import passwords
import ws_tokens
from config import settings
from organizations import (
    claim_document,
    document_access,
    get_organization_name,
    organization_for,
)
from sessions import SESSION_DURATION, create_session, delete_session, get_session_user
from users import upsert_github_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/auth", tags=["auth"])

SESSION_COOKIE = "session"
STATE_COOKIE = "oauth_state"
VERIFIER_COOKIE = "oauth_verifier"
NEXT_COOKIE = "oauth_next"
LOGIN_COOKIES = (STATE_COOKIE, VERIFIER_COOKIE, NEXT_COOKIE)
# El code de GitHub vence a los 10 minutos: las cookies del login, también.
LOGIN_COOKIE_MAX_AGE = 10 * 60


def callback_url() -> str:
    # Tiene que ser igual a la "Authorization callback URL" de la OAuth App.
    return f"{settings.app_url}/api/auth/github/callback"


def set_private_cookie(response: Response, key: str, value: str, max_age: int) -> None:
    # HttpOnly: JavaScript no la puede leer (un XSS no la roba).
    # SameSite=Lax: otros sitios no pueden mandarla en un POST (protección CSRF).
    # Secure: solo por HTTPS cuando el sitio usa HTTPS (deploy).
    response.set_cookie(
        key,
        value,
        max_age=max_age,
        path="/",
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
    )


def delete_private_cookie(response: Response, key: str) -> None:
    response.delete_cookie(
        key, path="/", httponly=True, secure=settings.cookie_secure, samesite="lax"
    )


def no_store(response: Response) -> Response:
    # Respuestas que dependen de quién pregunta: que nadie las guarde en caché.
    response.headers["Cache-Control"] = "no-store"
    return response


def check_same_origin(request: Request) -> None:
    """Defensa extra contra CSRF (además de SameSite) para pedidos que cambian algo: tienen que
    venir de nuestra propia página. Los navegadores siempre mandan Origin en un POST."""
    if request.headers.get("origin") != settings.app_url:
        raise HTTPException(status_code=403, detail="Origen no permitido")


def require_mode(mode: str) -> None:
    # Una ruta que no corresponde al modo actual responde como si no existiera.
    if settings.app_mode != mode:
        raise HTTPException(status_code=404, detail="Not Found")


@router.get("/me")
def read_current_user(response: Response, session: Annotated[str | None, Cookie()] = None) -> dict:
    no_store(response)
    user = get_session_user(session)
    if user is None:
        if session:
            # Cookie vencida, cerrada, alterada o de un usuario dado de baja: la borramos.
            delete_private_cookie(response, SESSION_COOKIE)
        return {"authenticated": False, "mode": settings.app_mode, "user": None}
    return {
        "authenticated": True,
        "mode": settings.app_mode,
        "user": {
            "login": user.login,
            "name": user.name,
            "avatar_url": user.avatar_url,
            "role": user.role,
            "organization": get_organization_name(user.organization_id),
        },
    }


class LoginRequest(BaseModel):
    # Límites de largo: nada enorme llega al hash (que es caro a propósito).
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=passwords.MAX_PASSWORD_LENGTH)


LOGIN_FAILED = (
    "Usuario o contraseña incorrectos. Después de "
    f"{passwords.MAX_FAILED_LOGINS} intentos fallidos la cuenta se bloquea "
    f"{int(passwords.LOCK_DURATION.total_seconds() // 60)} minutos."
)


@router.post("/login")
def password_login(
    body: LoginRequest,
    request: Request,
    session: Annotated[str | None, Cookie()] = None,
) -> Response:
    require_mode("empresa")
    check_same_origin(request)
    user = passwords.authenticate(body.username, body.password)
    if user is None:
        # Siempre el mismo mensaje: no revela si el usuario existe ni si está bloqueado.
        raise HTTPException(status_code=401, detail=LOGIN_FAILED)
    # Igual que con GitHub: nunca se reutiliza una sesión anterior al login.
    delete_session(session)
    response = no_store(Response(status_code=204))
    set_private_cookie(
        response, SESSION_COOKIE, create_session(user.id), int(SESSION_DURATION.total_seconds())
    )
    return response


@router.get("/ws-token")
def read_ws_token(
    response: Response,
    doc: Annotated[str, Query(max_length=64)],
    session: Annotated[str | None, Cookie()] = None,
) -> dict:
    no_store(response)
    if not ws_tokens.is_valid_document_name(doc):
        raise HTTPException(status_code=400, detail="Nombre de documento inválido")
    # Sin sesión (o con una vencida) es invitado: en modo portfolio edita igual (empresa "Demo");
    # en modo empresa no tiene empresa y no recibe token.
    user = get_session_user(session)
    organization_id = organization_for(user)
    if organization_id is None:
        raise HTTPException(status_code=401, detail="Iniciá sesión para abrir documentos")
    if settings.app_mode == "empresa":
        # Modo empresa: abrir un link nunca crea documentos (se crean con POST /org/documents).
        # Inexistente → 404; de otra empresa → 403. Ninguno de los dos recibe token.
        access = document_access(doc, organization_id)
        if access == "missing":
            raise HTTPException(status_code=404, detail="Documento no encontrado")
        if access == "other":
            raise HTTPException(status_code=403, detail="No tenés acceso a este documento")
    # Modo portfolio: el link es la forma de compartir; el primero que lo abre lo registra para
    # su empresa ("Demo"). Si es de otra empresa: 404, como si no existiera.
    elif not claim_document(doc, organization_id):
        raise HTTPException(status_code=404, detail="Documento no encontrado")
    token = ws_tokens.create_ws_token(api_secret=settings.api_secret, document_name=doc, user=user)
    return {"token": token}


@router.get("/github/login")
def github_login(next_path: Annotated[str | None, Query(alias="next")] = None) -> Response:
    require_mode("portfolio")
    state = oauth.generate_state()
    code_verifier = oauth.generate_code_verifier()
    authorize_url = oauth.build_authorize_url(
        client_id=settings.github_client_id,
        redirect_uri=callback_url(),
        state=state,
        code_challenge=oauth.code_challenge_for(code_verifier),
    )
    response = no_store(RedirectResponse(authorize_url, status_code=302))
    set_private_cookie(response, STATE_COOKIE, state, LOGIN_COOKIE_MAX_AGE)
    set_private_cookie(response, VERIFIER_COOKIE, code_verifier, LOGIN_COOKIE_MAX_AGE)
    set_private_cookie(
        response, NEXT_COOKIE, quote(oauth.safe_next_path(next_path), safe=""), LOGIN_COOKIE_MAX_AGE
    )
    return response


@router.get("/github/callback")
def github_callback(
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    iss: str | None = None,
    oauth_state: Annotated[str | None, Cookie()] = None,
    oauth_verifier: Annotated[str | None, Cookie()] = None,
    oauth_next: Annotated[str | None, Cookie()] = None,
    session: Annotated[str | None, Cookie()] = None,
) -> Response:
    require_mode("portfolio")

    def finish(location: str) -> Response:
        # Las cookies del login son de un solo uso: se borran siempre, salga bien o mal.
        response = no_store(RedirectResponse(location, status_code=303))
        for key in LOGIN_COOKIES:
            delete_private_cookie(response, key)
        return response

    failed_url = f"{settings.app_url}/?login=error"

    # error: el usuario tocó "Cancelar" en GitHub (access_denied) u otro problema de GitHub.
    if error or not code or not state or not oauth_state or not oauth_verifier:
        return finish(failed_url)
    if not oauth.is_expected_issuer(iss):
        logger.warning("Login rechazado: el emisor (iss) no es GitHub")
        return finish(failed_url)
    # compare_digest: compara en tiempo constante (sin pistas por timing).
    if not secrets.compare_digest(state.encode(), oauth_state.encode()):
        logger.warning("Login rechazado: el state no coincide")
        return finish(failed_url)

    try:
        access_token = oauth.exchange_code_for_token(
            client_id=settings.github_client_id,
            client_secret=settings.github_client_secret.get_secret_value(),
            code=code,
            code_verifier=oauth_verifier,
            redirect_uri=callback_url(),
        )
        profile = oauth.fetch_github_profile(access_token)
    except oauth.GitHubError as exc:
        # Se registra el motivo, nunca el code ni el token.
        logger.warning("Login con GitHub fallido: %s", exc)
        return finish(failed_url)

    user = upsert_github_user(profile.github_id, profile.login, profile.name, profile.avatar_url)
    # Si este navegador ya tenía una sesión, se cierra y se crea una nueva (evita la
    # "fijación de sesión": nunca se reutiliza un token anterior al login).
    delete_session(session)
    session_token = create_session(user.id)

    next_path = oauth.safe_next_path(unquote(oauth_next)) if oauth_next else "/"
    response = finish(f"{settings.app_url}{next_path}")
    set_private_cookie(
        response, SESSION_COOKIE, session_token, int(SESSION_DURATION.total_seconds())
    )
    return response


@router.post("/logout", status_code=204)
def logout(request: Request, session: Annotated[str | None, Cookie()] = None) -> Response:
    check_same_origin(request)
    delete_session(session)
    response = no_store(Response(status_code=204))
    delete_private_cookie(response, SESSION_COOKIE)
    return response
