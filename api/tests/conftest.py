"""Preparación compartida por las pruebas.

Las pruebas usan la base de desarrollo, pero solo tocan usuarios de prueba con github_id
negativo (GitHub usa ids positivos, así que nunca chocan con un usuario real). La tabla
documents solo se toca a través de la fixture `new_document`, que borra al terminar los
documentos que creó (y sus versiones).
"""

import pytest

import versions
from database import create_document, create_tables, get_connection
from users import User, upsert_github_user

TEST_GITHUB_ID = -1


def delete_test_users() -> None:
    # ON DELETE CASCADE borra también sus sesiones.
    with get_connection() as conn:
        conn.execute("DELETE FROM users WHERE github_id < 0")


@pytest.fixture(scope="session", autouse=True)
def tables():
    # Las mismas tablas que crea la API al arrancar (main.lifespan). Con una base vacía (como en
    # GitHub Actions) faltaba document_versions y fallaban las pruebas que guardan documentos.
    create_tables()
    versions.create_versions_table()
    yield
    delete_test_users()


@pytest.fixture
def new_document():
    """Crea documentos de prueba con create_document y los borra al terminar la prueba."""
    created: list[str] = []

    def make() -> str:
        created.append(create_document())
        return created[-1]

    yield make
    with get_connection() as conn:
        conn.execute("DELETE FROM document_versions WHERE document_name = ANY(%s)", (created,))
        conn.execute("DELETE FROM documents WHERE name = ANY(%s)", (created,))


@pytest.fixture
def test_user() -> User:
    delete_test_users()
    return upsert_github_user(TEST_GITHUB_ID, "usuario-de-prueba", "Usuario de Prueba", None)
