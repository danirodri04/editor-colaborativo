"""Usuarios con contraseña (paso 7.2).

- Las contraseñas se guardan como hash Argon2id (`argon2-cffi`, parámetros por defecto: perfil
  "low memory" de la RFC 9106). Argon2id es lento a propósito y usa mucha memoria: probar
  millones de contraseñas contra un hash robado cuesta muchísimo.
- Después de MAX_FAILED_LOGINS intentos fallidos seguidos, la cuenta se bloquea LOCK_DURATION.
- El mensaje de error es siempre el mismo (usuario inexistente, contraseña incorrecta, cuenta
  bloqueada o dada de baja) y siempre se calcula un hash: así no se puede averiguar qué usuarios
  existen, ni por el mensaje ni por el tiempo de respuesta.
"""

import re
from datetime import timedelta

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError

from database import get_connection
from users import USER_COLUMNS, User

MAX_FAILED_LOGINS = 5
LOCK_DURATION = timedelta(minutes=15)

# Largo en vez de reglas de "una mayúscula y un símbolo": es lo que más protege y lo más fácil
# de recordar (una frase). El máximo evita mandar textos enormes a un hash que es caro.
MIN_PASSWORD_LENGTH = 12
MAX_PASSWORD_LENGTH = 128

# Nombre de usuario: minúsculas, números, punto, guion y guion bajo. Único en todo el servidor.
USERNAME = re.compile(r"^[a-z0-9._-]{3,40}$")

_hasher = PasswordHasher()
# Hash de una contraseña que nadie usa: se verifica contra él cuando el usuario no existe, para
# tardar lo mismo que con un usuario real.
_DUMMY_HASH = _hasher.hash("contraseña ficticia para igualar los tiempos")


def normalize_username(username: str) -> str:
    return username.strip().lower()


def is_valid_username(username: str) -> bool:
    return USERNAME.fullmatch(username) is not None


def password_problem(password: str) -> str | None:
    """Motivo por el que la contraseña no sirve, o None si está bien."""
    if len(password) < MIN_PASSWORD_LENGTH:
        return f"La contraseña tiene que tener al menos {MIN_PASSWORD_LENGTH} caracteres."
    if len(password) > MAX_PASSWORD_LENGTH:
        return f"La contraseña puede tener como mucho {MAX_PASSWORD_LENGTH} caracteres."
    return None


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def _matches(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except VerificationError, InvalidHashError:
        return False


def authenticate(username: str, password: str) -> User | None:
    """Devuelve el usuario si el usuario y la contraseña son correctos y puede entrar."""
    username = normalize_username(username)
    if not is_valid_username(username) or len(password) > MAX_PASSWORD_LENGTH:
        _matches(_DUMMY_HASH, password[:MAX_PASSWORD_LENGTH])
        return None

    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT id, password_hash, is_active, locked_until > now() AS locked
            FROM users WHERE username = %s
            """,
            (username,),
        ).fetchone()

    if row is None or row[1] is None or not row[2] or row[3]:
        # No existe, no tiene contraseña, está dado de baja o bloqueado: mismo trabajo y misma
        # respuesta. Estando bloqueado no se cuentan más intentos ni se prueba la contraseña.
        _matches(_DUMMY_HASH, password)
        return None

    user_id, password_hash = row[0], row[1]
    if not _matches(password_hash, password):
        _register_failure(user_id)
        return None

    # Correcto: se reinicia el contador. Si cambiaron los parámetros de Argon2, se actualiza el
    # hash ahora, que tenemos la contraseña (lo recomienda la documentación de argon2-cffi).
    new_hash = hash_password(password) if _hasher.check_needs_rehash(password_hash) else None
    with get_connection() as conn:
        user_row = conn.execute(
            f"""
            UPDATE users AS u
            SET failed_logins = 0, locked_until = NULL,
                password_hash = COALESCE(%s, password_hash)
            WHERE id = %s
            RETURNING {USER_COLUMNS}
            """,
            (new_hash, user_id),
        ).fetchone()
    return User(*user_row)


def _register_failure(user_id: int) -> None:
    # En un solo UPDATE (sin carreras): suma el intento y, al llegar al máximo, bloquea la
    # cuenta y reinicia el contador para después del bloqueo.
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE users SET
                locked_until = CASE WHEN failed_logins + 1 >= %(max)s
                                    THEN now() + %(lock)s ELSE locked_until END,
                failed_logins = CASE WHEN failed_logins + 1 >= %(max)s
                                     THEN 0 ELSE failed_logins + 1 END
            WHERE id = %(id)s
            """,
            {"max": MAX_FAILED_LOGINS, "lock": LOCK_DURATION, "id": user_id},
        )
