"""Tokens cortos para conectarse al servidor de sync (paso 5.5).

El navegador pide un token a la API (`GET /auth/ws-token?doc=...`) y se lo da al sync al
conectarse. El sync verifica la firma: así sabe que el token lo emitió nuestra API, para qué
documento es y quién es (usuario de GitHub o invitado).

Es un JWT firmado con HMAC-SHA256 (HS256). La clave no es un secreto nuevo: se deriva de
API_SECRET con HKDF (RFC 5869), que ya comparten la API y el sync. Derivar una clave distinta
para cada uso evita usar el mismo secreto para dos cosas diferentes.
"""

import hashlib
import hmac
import re
import time

import jwt

from users import User

ALGORITHM = "HS256"
ISSUER = "editor-api"
AUDIENCE = "editor-sync"
# Solo se usa para abrir la conexión: un minuto alcanza y, si se filtra, sirve poco tiempo.
TOKEN_LIFETIME_SECONDS = 60
# Etiqueta de la derivación: el sync usa exactamente la misma.
KEY_INFO = b"editor-colaborativo ws-token v1"
# Los mismos nombres de documento que acepta la página /doc/[id].
DOCUMENT_NAME = re.compile(r"^[A-Za-z0-9-]{1,64}$")


def hkdf_sha256(secret: bytes, info: bytes, length: int = 32, salt: bytes = b"") -> bytes:
    """HKDF de la RFC 5869: "extract" (concentra el secreto) y "expand" (saca la clave)."""
    prk = hmac.new(salt or bytes(32), secret, hashlib.sha256).digest()
    output, block, counter = b"", b"", 1
    while len(output) < length:
        block = hmac.new(prk, block + info + bytes([counter]), hashlib.sha256).digest()
        output += block
        counter += 1
    return output[:length]


def signing_key(api_secret: str) -> bytes:
    return hkdf_sha256(api_secret.encode(), KEY_INFO)


def is_valid_document_name(name: str) -> bool:
    return DOCUMENT_NAME.fullmatch(name) is not None


def create_ws_token(*, api_secret: str, document_name: str, user: User | None) -> str:
    now = int(time.time())
    claims = {
        "iss": ISSUER,
        "aud": AUDIENCE,
        "iat": now,
        "exp": now + TOKEN_LIFETIME_SECONDS,
        "doc": document_name,
        # Invitado o usuario: el sync deja entrar a los dos (el modo invitado sigue editando).
        "sub": f"user:{user.id}" if user else "guest",
    }
    if user:
        claims["login"] = user.login
    return jwt.encode(claims, signing_key(api_secret), algorithm=ALGORITHM)


def read_ws_token(token: str, *, api_secret: str) -> dict:
    """Verifica un token (lo usan las pruebas; el sync hace lo mismo en JavaScript)."""
    # algorithms fijo: nunca se acepta el algoritmo que diga el token (por ejemplo "none").
    return jwt.decode(
        token,
        signing_key(api_secret),
        algorithms=[ALGORITHM],
        audience=AUDIENCE,
        issuer=ISSUER,
        options={"require": ["exp", "iat", "sub", "doc"]},
    )
