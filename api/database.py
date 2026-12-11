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
