"""Piezas del login con GitHub: OAuth 2.0 con PKCE (paso 5.4.4).

Las funciones puras (sin red) están separadas de las que hablan con GitHub para poder
probarlas fácil.
"""

import base64
import hashlib
import re
import secrets
from dataclasses import dataclass
from urllib.parse import urlencode

import httpx

AUTHORIZE_URL = "https://github.com/login/oauth/authorize"
TOKEN_URL = "https://github.com/login/oauth/access_token"
USER_URL = "https://api.github.com/user"
GITHUB_TIMEOUT_SECONDS = 10

MAX_NEXT_PATH_LENGTH = 200
GITHUB_LOGIN_PATTERN = re.compile(r"^[A-Za-z0-9-]{1,39}$")


class GitHubError(Exception):
    """GitHub rechazó el login o no respondió."""


@dataclass(frozen=True)
class GitHubProfile:
    github_id: int
    login: str
    name: str | None
    avatar_url: str | None


# --- Funciones puras ---


def generate_state() -> str:
    # Valor aleatorio que viaja a GitHub y vuelve: si no coincide con el de la cookie,
    # el pedido no lo empezó este navegador (protección CSRF del login).
    return secrets.token_urlsafe(32)


def generate_code_verifier() -> str:
    # PKCE: secreto de un solo uso (86 caracteres; la norma pide entre 43 y 128).
    return secrets.token_urlsafe(64)


def code_challenge_for(code_verifier: str) -> str:
    # A GitHub le mandamos solo el hash (S256). El verifier lo mostramos recién al canjear el
    # code: si alguien roba el code en el camino, sin el verifier no le sirve.
    digest = hashlib.sha256(code_verifier.encode("ascii")).digest()
    return base64.urlsafe_b64encode(digest).rstrip(b"=").decode("ascii")


# Emisor que GitHub manda en el callback (parámetro `iss`, RFC 9207).
GITHUB_ISSUER = "https://github.com/login/oauth"


def is_expected_issuer(iss: str | None) -> bool:
    """RFC 9207: si el callback trae `iss`, tiene que ser GitHub.

    Protege contra la "confusión de emisor" (una respuesta de otro servidor de login que se hace
    pasar por GitHub). Si no viene se acepta: GitHub no publica metadatos que lo hagan obligatorio.
    """
    return iss is None or secrets.compare_digest(iss.encode(), GITHUB_ISSUER.encode())


def safe_next_path(value: str | None) -> str:
    """Adónde volver después del login. Solo se aceptan rutas de nuestro sitio ("/doc/...");
    si no, cualquiera podría usar nuestro login para mandar gente a otra página (open redirect).
    """
    if not value or len(value) > MAX_NEXT_PATH_LENGTH:
        return "/"
    # "//otro-sitio.com" y "/\\otro-sitio.com" los navegadores los toman como otro dominio.
    if not value.startswith("/") or value.startswith("//") or "\\" in value:
        return "/"
    if any(ord(char) < 32 or ord(char) == 127 for char in value):
        return "/"
    return value


def build_authorize_url(client_id: str, redirect_uri: str, state: str, code_challenge: str) -> str:
    # Sin "scope": solo pedimos el perfil público (mínimo privilegio).
    query = urlencode(
        {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "state": state,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
        }
    )
    return f"{AUTHORIZE_URL}?{query}"


def parse_github_profile(data: object) -> GitHubProfile:
    """Valida la respuesta de GitHub antes de guardarla (no confiamos en datos externos)."""
    if not isinstance(data, dict):
        raise GitHubError("Perfil con formato inesperado")
    github_id = data.get("id")
    login = data.get("login")
    # bool es subclase de int en Python: True no es un id válido.
    if not isinstance(github_id, int) or isinstance(github_id, bool) or github_id <= 0:
        raise GitHubError("Perfil sin id válido")
    if not isinstance(login, str) or not GITHUB_LOGIN_PATTERN.fullmatch(login):
        raise GitHubError("Perfil sin login válido")

    name = data.get("name")
    if not isinstance(name, str) or not name.strip() or len(name) > 255:
        name = None
    avatar_url = data.get("avatar_url")
    if not isinstance(avatar_url, str) or not avatar_url.startswith("https://"):
        avatar_url = None
    elif len(avatar_url) > 500:
        avatar_url = None
    return GitHubProfile(github_id=github_id, login=login, name=name, avatar_url=avatar_url)


# --- Pedidos a GitHub ---


def exchange_code_for_token(
    *, client_id: str, client_secret: str, code: str, code_verifier: str, redirect_uri: str
) -> str:
    """Canjea el code (vale 10 minutos y un solo uso) por un token de acceso de GitHub."""
    try:
        response = httpx.post(
            TOKEN_URL,
            data={
                "client_id": client_id,
                "client_secret": client_secret,
                "code": code,
                "code_verifier": code_verifier,
                "redirect_uri": redirect_uri,
            },
            headers={"Accept": "application/json"},
            timeout=GITHUB_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        data = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise GitHubError("No se pudo canjear el code") from exc

    token = data.get("access_token") if isinstance(data, dict) else None
    if not isinstance(token, str) or not token:
        # GitHub responde 200 con {"error": "bad_verification_code"} si algo no cierra.
        reason = data.get("error") if isinstance(data, dict) else None
        raise GitHubError(f"GitHub rechazó el code ({reason})")
    return token


def fetch_github_profile(access_token: str) -> GitHubProfile:
    """Lee el perfil público. El token se usa solo para esto y después se descarta."""
    try:
        response = httpx.get(
            USER_URL,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Accept": "application/vnd.github+json",
            },
            timeout=GITHUB_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        data = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise GitHubError("No se pudo leer el perfil") from exc
    return parse_github_profile(data)
