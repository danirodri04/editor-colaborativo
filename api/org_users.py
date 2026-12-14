"""Empresas y sus usuarios con contraseña (paso 7.3).

Todas las funciones que tocan usuarios reciben la empresa (`organization_id`) y la usan en el
WHERE: así un administrador nunca puede ver ni cambiar usuarios de otra empresa, aunque mande
el id de uno ajeno. Las contraseñas las escribe una persona; acá nunca se generan ni se guardan
en texto: solo su hash Argon2id.
"""

from dataclasses import dataclass

import psycopg

from database import get_connection
from passwords import hash_password, is_valid_username, normalize_username, password_problem

MAX_NAME_LENGTH = 80


class InvalidData(ValueError):
    """Datos que no cumplen las reglas (el mensaje se puede mostrar tal cual)."""


@dataclass(frozen=True)
class OrgUser:
    id: int
    username: str
    name: str | None
    role: str
    is_active: bool
    is_locked: bool


def _check_user_data(username: str, name: str | None, password: str, role: str) -> str:
    username = normalize_username(username)
    if not is_valid_username(username):
        raise InvalidData(
            "El usuario tiene que tener de 3 a 40 caracteres: minúsculas, números, punto, "
            "guion o guion bajo."
        )
    if name is not None and len(name) > MAX_NAME_LENGTH:
        raise InvalidData(f"El nombre puede tener como mucho {MAX_NAME_LENGTH} caracteres.")
    if role not in ("admin", "member"):
        raise InvalidData("Rol inválido.")
    problem = password_problem(password)
    if problem:
        raise InvalidData(problem)
    return username


def _insert_user(conn, org_id: int, username, name, password, role) -> int:
    try:
        return conn.execute(
            """
            INSERT INTO users (username, login, name, password_hash, role, organization_id)
            VALUES (%s, %s, %s, %s, %s, %s) RETURNING id
            """,
            (username, username, name or None, hash_password(password), role, org_id),
        ).fetchone()[0]
    except psycopg.errors.UniqueViolation as error:
        raise InvalidData("Ese nombre de usuario ya existe.") from error


def create_organization_with_admin(
    org_name: str, username: str, name: str | None, password: str
) -> int:
    """Crea la empresa y su primer administrador juntos (si algo falla, no queda nada a medias).
    Lo usa el comando de consola `manage.py`."""
    org_name = org_name.strip()
    if not 2 <= len(org_name) <= MAX_NAME_LENGTH:
        raise InvalidData(f"El nombre de la empresa tiene que tener de 2 a {MAX_NAME_LENGTH}.")
    username = _check_user_data(username, name, password, "admin")
    with get_connection() as conn:  # una sola transacción
        try:
            org_id = conn.execute(
                "INSERT INTO organizations (name) VALUES (%s) RETURNING id", (org_name,)
            ).fetchone()[0]
        except psycopg.errors.UniqueViolation as error:
            raise InvalidData("Ya existe una empresa con ese nombre.") from error
        _insert_user(conn, org_id, username, name, password, "admin")
    return org_id


def create_user(
    org_id: int, username: str, name: str | None, password: str, role: str = "member"
) -> int:
    username = _check_user_data(username, name, password, role)
    with get_connection() as conn:
        return _insert_user(conn, org_id, username, name, password, role)


def list_users(org_id: int) -> list[OrgUser]:
    """Los usuarios con contraseña de la empresa (activos primero, después por nombre)."""
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, username, name, role, is_active,
                   locked_until IS NOT NULL AND locked_until > now()
            FROM users
            WHERE organization_id = %s AND username IS NOT NULL
            ORDER BY is_active DESC, username
            """,
            (org_id,),
        ).fetchall()
    return [OrgUser(*row) for row in rows]


def deactivate_user(org_id: int, user_id: int) -> bool:
    """Da de baja (no borra: sus documentos y versiones quedan). Cierra todas sus sesiones.
    Devuelve False si el usuario no es de esa empresa."""
    with get_connection() as conn:
        updated = conn.execute(
            """
            UPDATE users SET is_active = false, updated_at = now()
            WHERE id = %s AND organization_id = %s AND username IS NOT NULL
            """,
            (user_id, org_id),
        ).rowcount
        if updated:
            conn.execute("DELETE FROM sessions WHERE user_id = %s", (user_id,))
    return updated == 1


def reset_password(org_id: int, user_id: int, password: str) -> bool:
    """Pone una contraseña nueva, desbloquea la cuenta y cierra sus sesiones (si alguien
    conocía la anterior, queda afuera). Devuelve False si el usuario no es de esa empresa."""
    problem = password_problem(password)
    if problem:
        raise InvalidData(problem)
    with get_connection() as conn:
        updated = conn.execute(
            """
            UPDATE users
            SET password_hash = %s, failed_logins = 0, locked_until = NULL, updated_at = now()
            WHERE id = %s AND organization_id = %s AND username IS NOT NULL
            """,
            (hash_password(password), user_id, org_id),
        ).rowcount
        if updated:
            conn.execute("DELETE FROM sessions WHERE user_id = %s", (user_id,))
    return updated == 1
