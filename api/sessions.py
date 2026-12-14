"""Sesiones de login (paso 5.4).

El navegador guarda un token aleatorio en una cookie. En la base guardamos solo su hash:
si alguien llegara a leer la base, no podría usar esos datos para entrar.
"""

import hashlib
import secrets
from datetime import timedelta

from config import settings
from database import get_connection
from users import USER_COLUMNS, User

SESSION_DURATION = timedelta(days=7)

# Un token de token_urlsafe(32) tiene 43 caracteres. Algo mucho más largo es basura:
# lo rechazamos sin ir a la base.
MAX_TOKEN_LENGTH = 100


def generate_session_token() -> str:
    # 32 bytes (256 bits) del generador aleatorio seguro del sistema: imposible de adivinar.
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    # SHA-256 alcanza porque el token es aleatorio y largo. Los hashes lentos (bcrypt, argon2)
    # son para contraseñas, que las elige una persona y se pueden adivinar probando.
    return hashlib.sha256(token.encode()).hexdigest()


def _is_plausible_token(token: str | None) -> bool:
    return bool(token) and len(token) <= MAX_TOKEN_LENGTH


def create_session(user_id: int) -> str:
    """Abre una sesión y devuelve el token (va a la cookie; en la base queda solo el hash)."""
    token = generate_session_token()
    with get_connection() as conn:
        # El vencimiento lo calcula PostgreSQL (now()), igual que la comparación al leerla:
        # una sola fuente de la hora.
        conn.execute(
            """
            INSERT INTO sessions (token_hash, user_id, expires_at)
            VALUES (%s, %s, now() + %s)
            """,
            (hash_token(token), user_id, SESSION_DURATION),
        )
    return token


def get_session_user(token: str | None) -> User | None:
    """Devuelve el usuario de la sesión, o None si el token no existe, fue alterado o venció.

    También None si el usuario fue dado de baja, o si es de GitHub y la API está en modo empresa
    (ahí solo valen las cuentas con contraseña: una sesión vieja de GitHub no sirve).
    """
    if not _is_plausible_token(token):
        return None
    only_password_users = settings.app_mode == "empresa"
    with get_connection() as conn:
        row = conn.execute(
            f"""
            SELECT {USER_COLUMNS}
            FROM sessions AS s
            JOIN users AS u ON u.id = s.user_id
            WHERE s.token_hash = %s AND s.expires_at > now() AND u.is_active
              AND (NOT %s OR u.password_hash IS NOT NULL)
            """,
            (hash_token(token), only_password_users),
        ).fetchone()
    return User(*row) if row else None


def delete_session(token: str | None) -> None:
    """Cierra la sesión: después de esto el token ya no sirve, aunque alguien lo haya copiado."""
    if not _is_plausible_token(token):
        return
    with get_connection() as conn:
        conn.execute("DELETE FROM sessions WHERE token_hash = %s", (hash_token(token),))


def delete_user_sessions(user_id: int) -> None:
    """Cierra todas las sesiones de un usuario (al darlo de baja o cambiarle la contraseña)."""
    with get_connection() as conn:
        conn.execute("DELETE FROM sessions WHERE user_id = %s", (user_id,))


def delete_expired_sessions() -> int:
    """Limpia las sesiones vencidas. Devuelve cuántas borró."""
    with get_connection() as conn:
        return conn.execute("DELETE FROM sessions WHERE expires_at <= now()").rowcount
