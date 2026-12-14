"""Empresas y acceso a documentos (paso 7.1).

Regla única: una persona solo ve y edita documentos de su propia empresa.

- Con sesión: su empresa es la de su usuario.
- Sin sesión (invitado): en modo portfolio es de "Demo" (como todo lo anterior, así el modo
  portfolio funciona igual que antes); en modo empresa no tiene empresa y no entra a nada.

Un documento queda registrado a nombre de una empresa la primera vez que alguien pide el
token para abrirlo (ver `claim_document`). Desde ese momento, nadie de otra empresa puede
abrirlo ni ver su historial.
"""

from config import settings
from database import DEMO_ORGANIZATION, get_connection
from users import User


def get_organization_id(name: str) -> int | None:
    with get_connection() as conn:
        row = conn.execute("SELECT id FROM organizations WHERE name = %s", (name,)).fetchone()
    return row[0] if row else None


def get_organization_name(organization_id: int) -> str | None:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT name FROM organizations WHERE id = %s", (organization_id,)
        ).fetchone()
    return row[0] if row else None


def organization_for(user: User | None) -> int | None:
    """Empresa de quien hace el pedido, o None si no puede entrar a ningún documento."""
    if user is not None:
        return user.organization_id
    if settings.app_mode == "portfolio":
        return get_organization_id(DEMO_ORGANIZATION)
    return None


def claim_document(name: str, organization_id: int) -> bool:
    """Registra el documento para la empresa si todavía no existe, y dice si es de ella.

    Se hace en un solo INSERT ... ON CONFLICT DO NOTHING: si dos empresas piden el mismo nombre
    al mismo tiempo, PostgreSQL deja entrar una sola fila y la otra empresa recibe False.
    El contenido arranca vacío hasta que el sync guarde el primer cambio.
    """
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO documents (name, content, organization_id)
            VALUES (%s, %s, %s)
            ON CONFLICT (name) DO NOTHING
            """,
            (name, b"", organization_id),
        )
        row = conn.execute(
            "SELECT organization_id FROM documents WHERE name = %s", (name,)
        ).fetchone()
    return row is not None and row[0] == organization_id


def list_documents(organization_id: int, limit: int = 500) -> list[tuple]:
    """Documentos de la empresa con contenido (los registrados pero nunca escritos no
    aparecen), del más reciente al más viejo. Devuelve (name, title, updated_at)."""
    with get_connection() as conn:
        return conn.execute(
            """
            SELECT name, title, updated_at FROM documents
            WHERE organization_id = %s AND length(content) > 0
            ORDER BY updated_at DESC
            LIMIT %s
            """,
            (organization_id, limit),
        ).fetchall()


def document_belongs_to(name: str, organization_id: int) -> bool:
    """Solo lee: sirve para rutas que no crean documentos (por ejemplo, el historial)."""
    with get_connection() as conn:
        row = conn.execute(
            "SELECT 1 FROM documents WHERE name = %s AND organization_id = %s",
            (name, organization_id),
        ).fetchone()
    return row is not None
