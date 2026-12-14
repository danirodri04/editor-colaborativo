"""Usuarios (paso 5.4: GitHub; etapa 7: empresas)."""

from dataclasses import dataclass

from database import DEMO_ORGANIZATION, get_connection

# Columnas que forman un User, en el mismo orden que la clase (las usan también las sesiones).
USER_COLUMNS = "u.id, u.github_id, u.login, u.name, u.avatar_url, u.organization_id, u.role"


@dataclass(frozen=True)
class User:
    id: int
    github_id: int | None
    login: str
    name: str | None
    avatar_url: str | None
    organization_id: int
    role: str  # "admin" o "member"

    @property
    def is_admin(self) -> bool:
        return self.role == "admin"


def upsert_github_user(
    github_id: int, login: str, name: str | None, avatar_url: str | None
) -> User:
    """Crea el usuario la primera vez; las siguientes actualiza sus datos (pueden cambiar en
    GitHub). Se busca por github_id, que nunca cambia."""
    with get_connection() as conn:
        row = conn.execute(
            f"""
            INSERT INTO users AS u (github_id, login, name, avatar_url, organization_id)
            VALUES (%s, %s, %s, %s, (SELECT id FROM organizations WHERE name = %s))
            ON CONFLICT (github_id) DO UPDATE
                SET login = EXCLUDED.login,
                    name = EXCLUDED.name,
                    avatar_url = EXCLUDED.avatar_url,
                    updated_at = now()
            RETURNING {USER_COLUMNS}
            """,
            (github_id, login, name, avatar_url, DEMO_ORGANIZATION),
        ).fetchone()
    return User(*row)
