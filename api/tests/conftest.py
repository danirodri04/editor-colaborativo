"""Preparación compartida por las pruebas.

Las pruebas usan la base de desarrollo, pero solo tocan usuarios de prueba con github_id
negativo (GitHub usa ids positivos, así que nunca chocan con un usuario real). La tabla
documents no se toca.
"""

import pytest

from database import create_tables, get_connection
from users import User, upsert_github_user

TEST_GITHUB_ID = -1


def delete_test_users() -> None:
    # ON DELETE CASCADE borra también sus sesiones.
    with get_connection() as conn:
        conn.execute("DELETE FROM users WHERE github_id < 0")


@pytest.fixture(scope="session", autouse=True)
def tables():
    create_tables()
    yield
    delete_test_users()


@pytest.fixture
def test_user() -> User:
    delete_test_users()
    return upsert_github_user(TEST_GITHUB_ID, "usuario-de-prueba", "Usuario de Prueba", None)
