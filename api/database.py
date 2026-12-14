import psycopg

from config import settings

# Empresa a la que pasan los documentos y usuarios que existían antes de la etapa 7. En modo
# portfolio todos (invitados incluidos) son de esta empresa, así todo funciona como antes.
DEMO_ORGANIZATION = "Demo"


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
        create_organizations(conn)


def create_organizations(conn: psycopg.Connection) -> None:
    """Empresas (paso 7.1). Solo agrega cosas: ningún dato existente se borra."""
    conn.execute("""
        CREATE TABLE IF NOT EXISTS organizations (
            id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            name       TEXT NOT NULL UNIQUE,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )
    """)
    conn.execute(
        "INSERT INTO organizations (name) VALUES (%s) ON CONFLICT (name) DO NOTHING",
        (DEMO_ORGANIZATION,),
    )
    # Usuarios y documentos pasan a tener empresa. Los que ya existían van a "Demo" y después
    # la columna se vuelve obligatoria: nada puede quedar sin empresa.
    # Sin ON DELETE CASCADE: borrar una empresa con datos da error en vez de borrarlos.
    for table in ("users", "documents"):  # nombres fijos, no vienen de afuera
        conn.execute(
            f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS organization_id BIGINT "
            "REFERENCES organizations (id)"
        )
        conn.execute(
            f"UPDATE {table} SET organization_id = "
            "(SELECT id FROM organizations WHERE name = %s) WHERE organization_id IS NULL",
            (DEMO_ORGANIZATION,),
        )
        conn.execute(f"ALTER TABLE {table} ALTER COLUMN organization_id SET NOT NULL")
    conn.execute(
        "CREATE INDEX IF NOT EXISTS documents_organization_idx "
        "ON documents (organization_id, updated_at DESC)"
    )


def list_document_names() -> list[str]:
    with get_connection() as conn:
        rows = conn.execute("SELECT name FROM documents ORDER BY name").fetchall()
    return [row[0] for row in rows]


def get_document(name: str) -> bytes | None:
    """Contenido guardado, o None si el documento no existe o todavía está vacío (recién
    registrado para su empresa, sin nada escrito): para el sync es un documento nuevo."""
    with get_connection() as conn:
        row = conn.execute(
            "SELECT content FROM documents WHERE name = %s",
            (name,),
        ).fetchone()
    return row[0] if row and row[0] else None


def save_document(name: str, content: bytes) -> bool:
    """Guarda el contenido. Devuelve False si el documento no está registrado: los documentos
    se crean solo al pedir el token (ahí se les asigna la empresa), nunca desde acá."""
    with get_connection() as conn:
        cursor = conn.execute(
            "UPDATE documents SET content = %s, updated_at = now() WHERE name = %s",
            (content, name),
        )
    return cursor.rowcount == 1
