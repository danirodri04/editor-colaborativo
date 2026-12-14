import psycopg

from config import settings


def get_connection() -> psycopg.Connection:
    return psycopg.connect(settings.database_url)


def create_tables() -> None:
    # IF NOT EXISTS: si la tabla ya existe no la toca (los documentos guardados no se pierden).
    with get_connection() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS documents (
                name       TEXT PRIMARY KEY,
                content    BYTEA NOT NULL,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        """)
        # Usuarios que entraron con GitHub. github_id es el número fijo de la cuenta:
        # el login (nombre de usuario) se puede cambiar en GitHub, el id no.
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                github_id  BIGINT NOT NULL UNIQUE,
                login      TEXT NOT NULL,
                name       TEXT,
                avatar_url TEXT,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            )
        """)
        # Sesiones abiertas. Se guarda el hash del token, nunca el token.
        # ON DELETE CASCADE: si se borra un usuario, se borran sus sesiones.
        conn.execute("""
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                user_id    BIGINT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                expires_at TIMESTAMPTZ NOT NULL
            )
        """)
        conn.execute("CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id)")


def list_document_names() -> list[str]:
    with get_connection() as conn:
        rows = conn.execute("SELECT name FROM documents ORDER BY name").fetchall()
    return [row[0] for row in rows]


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
