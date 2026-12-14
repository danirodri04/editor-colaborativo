"""Usuarios que entran con GitHub (paso 5.4)."""

from dataclasses import dataclass

from database import get_connection


@dataclass(frozen=True)
class User:
    id: int
    github_id: int
    login: str
    name: str | None
    avatar_url: str | None


def upsert_github_user(
    github_id: int, login: str, name: str | None, avatar_url: str | None
) -> User:
    """Crea el usuario la primera vez; las siguientes actualiza sus datos (pueden cambiar en
    GitHub). Se busca por github_id, que nunca cambia."""
    with get_connection() as conn:
        row = conn.execute(
            """
            INSERT INTO users (github_id, login, name, avatar_url)
            VALUES (%s, %s, %s, %s)
            ON CONFLICT (github_id) DO UPDATE
                SET login = EXCLUDED.login,
                    name = EXCLUDED.name,
                    avatar_url = EXCLUDED.avatar_url,
                    updated_at = now()
            RETURNING id, github_id, login, name, avatar_url
            """,
            (github_id, login, name, avatar_url),
        ).fetchone()
    return User(*row)
