import psycopg

from config import settings


def get_connection() -> psycopg.Connection:
    return psycopg.connect(settings.database_url)


def create_tables() -> None:
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS documents (
                name       TEXT PRIMARY KEY,
                content    BYTEA NOT NULL,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        """)


def get_document(name: str) -> bytes | None:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT content FROM documents WHERE name = %s",
            (name,),
        ).fetchone()
    return row[0] if row else None


def save_document(name: str, content: bytes) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO documents (name, content)
            VALUES (%s, %s)
            ON CONFLICT (name) DO UPDATE
                SET content = EXCLUDED.content,
                    updated_at = now()
            """,
            (name, content),
        )
