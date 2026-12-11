"""Historial de versiones de los documentos (paso 5.6).

Una versión es una copia completa del estado de Yjs de un documento en un momento dado.

- Automáticas: cuando el sync guarda un documento, si la última versión tiene más de
  10 minutos (o no hay ninguna), se guarda una nueva.
- Manuales: un usuario con sesión pide "Guardar versión" (llega por el sync, que tiene el
  contenido actual y sabe quién es por el token).
- Antes de restaurar: se guarda el estado actual, para poder volver atrás.

Se guardan las últimas 50 por documento; las más viejas se borran solas.
"""

from datetime import timedelta
from typing import Literal

import psycopg

from database import get_connection

AUTO_INTERVAL = timedelta(minutes=10)
MAX_VERSIONS_PER_DOCUMENT = 50
VersionKind = Literal["auto", "manual", "before_restore"]
KINDS: tuple[VersionKind, ...] = ("auto", "manual", "before_restore")


def create_versions_table() -> None:
    with get_connection() as conn:
        _create_versions_table(conn)


def _create_versions_table(conn: psycopg.Connection) -> None:
    conn.execute(f"""
        CREATE TABLE IF NOT EXISTS document_versions (
            id            BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            document_name TEXT NOT NULL,
            content       BYTEA NOT NULL,
            kind          TEXT NOT NULL CHECK (kind IN {KINDS}),
            -- Si se borra el usuario, la versión queda (sin autor).
            created_by    BIGINT REFERENCES users (id) ON DELETE SET NULL,
            created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
        )
    """)
    conn.execute(
        "CREATE INDEX IF NOT EXISTS document_versions_name_idx "
        "ON document_versions (document_name, id DESC)"
    )


def _prune(conn: psycopg.Connection, document_name: str) -> None:
    # Deja solo las últimas MAX_VERSIONS_PER_DOCUMENT (el id crece con cada versión nueva).
    conn.execute(
        """
        DELETE FROM document_versions
        WHERE document_name = %s
          AND id NOT IN (
              SELECT id FROM document_versions
              WHERE document_name = %s
              ORDER BY id DESC
              LIMIT %s
          )
        """,
        (document_name, document_name, MAX_VERSIONS_PER_DOCUMENT),
    )


def save_version(
    document_name: str, content: bytes, kind: VersionKind, author_id: int | None
) -> dict:
    with get_connection() as conn:
        row = conn.execute(
            """
            INSERT INTO document_versions (document_name, content, kind, created_by)
            VALUES (%s, %s, %s, %s)
            RETURNING id, created_at
            """,
            (document_name, content, kind, author_id),
        ).fetchone()
        _prune(conn, document_name)
    return {"id": row[0], "created_at": row[1]}


def save_auto_version_if_due(document_name: str, content: bytes) -> bool:
    """Guarda una versión automática si pasaron 10 minutos desde la última. Devuelve si guardó."""
    with get_connection() as conn:
        # Un solo INSERT ... WHERE NOT EXISTS: la decisión y el guardado van juntos.
        row = conn.execute(
            """
            INSERT INTO document_versions (document_name, content, kind)
            SELECT %s, %s, 'auto'
            WHERE NOT EXISTS (
                SELECT 1 FROM document_versions
                WHERE document_name = %s AND created_at > now() - %s
            )
            RETURNING id
            """,
            (document_name, content, document_name, AUTO_INTERVAL),
        ).fetchone()
        if row:
            _prune(conn, document_name)
    return row is not None


def list_versions(document_name: str) -> list[dict]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT v.id, v.kind, v.created_at, u.login, u.name
            FROM document_versions v
            LEFT JOIN users u ON u.id = v.created_by
            WHERE v.document_name = %s
            ORDER BY v.id DESC
            """,
            (document_name,),
        ).fetchall()
    return [
        {
            "id": version_id,
            "kind": kind,
            "created_at": created_at.isoformat(),
            "author": {"login": login, "name": name} if login else None,
        }
        for version_id, kind, created_at, login, name in rows
    ]


def get_version_content(document_name: str, version_id: int) -> bytes | None:
    # Se pide el nombre del documento también: una versión solo se lee desde su documento.
    with get_connection() as conn:
        row = conn.execute(
            "SELECT content FROM document_versions WHERE id = %s AND document_name = %s",
            (version_id, document_name),
        ).fetchone()
    return row[0] if row else None
