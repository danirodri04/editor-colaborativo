"""Preparación compartida por las pruebas.

Las pruebas usan la base de desarrollo, pero solo tocan datos de prueba, que se reconocen así:
- usuarios con github_id negativo (GitHub usa ids positivos, nunca chocan con uno real) o,
  si tienen contraseña, con nombre de usuario "pytest-...";
- documentos, versiones y empresas cuyo nombre empieza con "pytest-" (los documentos reales
  tienen nombres UUID y las empresas reales no empiezan así).
Al terminar se borran solo esos datos de prueba.
"""

import uuid

import pytest

from database import create_tables, get_connection
from organizations import claim_document, get_organization_id
from users import User, upsert_github_user

TEST_GITHUB_ID = -1
TEST_PREFIX = "pytest-"


def delete_test_users() -> None:
    # ON DELETE CASCADE borra también sus sesiones.
    with get_connection() as conn:
        conn.execute(
            "DELETE FROM users WHERE github_id < 0 OR username LIKE %s", (f"{TEST_PREFIX}%",)
        )


def delete_test_data() -> None:
    # Orden: primero lo que apunta a otras tablas (versiones, documentos, usuarios), al final
    # las empresas. Las versiones de prueba se borran por el nombre de su documento.
    like = f"{TEST_PREFIX}%"
    with get_connection() as conn:
        conn.execute("DELETE FROM document_versions WHERE document_name LIKE %s", (like,))
        conn.execute("DELETE FROM documents WHERE name LIKE %s", (like,))
    delete_test_users()
    with get_connection() as conn:
        conn.execute("DELETE FROM organizations WHERE name LIKE %s", (like,))


@pytest.fixture(scope="session", autouse=True)
def tables():
    import versions  # crea document_versions antes de cualquier prueba

    create_tables()
    versions.create_versions_table()
    yield
    delete_test_data()


@pytest.fixture
def test_user() -> User:
    delete_test_users()
    return upsert_github_user(TEST_GITHUB_ID, "usuario-de-prueba", "Usuario de Prueba", None)


@pytest.fixture
def demo_document() -> str:
    """Documento de prueba ya registrado para la empresa Demo (la del modo portfolio)."""
    name = f"{TEST_PREFIX}{uuid.uuid4()}"
    assert claim_document(name, get_organization_id("Demo"))
    return name
