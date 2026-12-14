"""Login con usuario y contraseña (paso 7.2).

Las contraseñas de estas pruebas son inventadas y solo existen acá. Los usuarios se llaman
"pytest-..." y se borran al terminar (conftest.py).
"""

import uuid

import pytest
from argon2 import PasswordHasher
from fastapi.testclient import TestClient

import passwords
from config import settings
from database import get_connection
from main import app
from sessions import create_session, get_session_user

PASSWORD = "una frase de prueba larga"  # inventada, solo para estas pruebas


@pytest.fixture
def company_mode(monkeypatch):
    monkeypatch.setattr(settings, "app_mode", "empresa")


@pytest.fixture
def member():
    """Usuario con contraseña en una empresa de prueba. Devuelve (id, username)."""
    username = f"pytest-{uuid.uuid4().hex[:8]}"
    with get_connection() as conn:
        org_id = conn.execute(
            "INSERT INTO organizations (name) VALUES (%s) RETURNING id",
            (f"pytest-org-{uuid.uuid4()}",),
        ).fetchone()[0]
        user_id = conn.execute(
            """
            INSERT INTO users (username, login, name, password_hash, organization_id)
            VALUES (%s, %s, %s, %s, %s) RETURNING id
            """,
            (username, username, "Ana Prueba", passwords.hash_password(PASSWORD), org_id),
        ).fetchone()[0]
    return user_id, username


def login(client: TestClient, username: str, password: str, origin: str | None = None):
    headers = {"Origin": origin or settings.app_url}
    return client.post(
        "/auth/login", json={"username": username, "password": password}, headers=headers
    )


def set_user(user_id: int, **values) -> None:
    columns = ", ".join(f"{name} = %s" for name in values)  # nombres escritos en las pruebas
    with get_connection() as conn:
        conn.execute(f"UPDATE users SET {columns} WHERE id = %s", (*values.values(), user_id))


def read_user(user_id: int) -> tuple:
    with get_connection() as conn:
        return conn.execute(
            "SELECT failed_logins, locked_until IS NOT NULL, password_hash "
            "FROM users WHERE id = %s",
            (user_id,),
        ).fetchone()


# --- Hash y reglas ---


def test_passwords_are_stored_as_argon2id_hashes():
    stored = passwords.hash_password(PASSWORD)
    assert stored.startswith("$argon2id$") and PASSWORD not in stored
    assert passwords.hash_password(PASSWORD) != stored  # sal aleatoria: nunca el mismo hash


def test_password_rules_are_about_length():
    assert passwords.password_problem("corta") is not None
    assert passwords.password_problem("x" * 12) is None
    assert passwords.password_problem("x" * 129) is not None


def test_usernames_are_normalized_and_validated():
    assert passwords.normalize_username("  Ana.Perez ") == "ana.perez"
    assert passwords.is_valid_username("ana.perez")
    for bad in ["ab", "ana perez", "ana@empresa", "a" * 41, "ñandu"]:
        assert not passwords.is_valid_username(bad), bad


# --- Login ---


def test_login_opens_a_session(company_mode, member):
    client = TestClient(app)
    response = login(client, member[1].upper(), PASSWORD)  # el usuario no distingue mayúsculas
    assert response.status_code == 204
    cookie = response.headers["set-cookie"].lower()
    assert "session=" in cookie and "httponly" in cookie and "samesite=lax" in cookie
    me = client.get("/auth/me").json()
    assert me["authenticated"] is True and me["mode"] == "empresa"
    assert me["user"]["login"] == member[1] and me["user"]["role"] == "member"
    assert me["user"]["organization"].startswith("pytest-org-")


def test_wrong_password_and_unknown_user_get_the_same_answer(company_mode, member):
    client = TestClient(app)
    wrong = login(client, member[1], "otra frase incorrecta")
    unknown = login(client, "pytest-no-existe", PASSWORD)
    assert wrong.status_code == unknown.status_code == 401
    assert wrong.json() == unknown.json()  # mismo mensaje: no revela qué usuarios existen
    assert "session" not in client.cookies


def test_unknown_users_also_pay_for_a_hash(company_mode, monkeypatch):
    # Así el tiempo de respuesta no delata si el usuario existe.
    calls = []
    original = passwords._matches
    monkeypatch.setattr(passwords, "_matches", lambda h, p: calls.append(1) or original(h, p))
    login(TestClient(app), "pytest-no-existe", PASSWORD)
    login(TestClient(app), "nombre inválido!", PASSWORD)
    assert len(calls) == 2


def test_account_is_locked_after_too_many_failures(company_mode, member):
    client = TestClient(app)
    user_id, username = member
    for _ in range(passwords.MAX_FAILED_LOGINS):
        assert login(client, username, "otra frase incorrecta").status_code == 401
    assert read_user(user_id)[1] is True  # bloqueada
    # Bloqueada: ni la contraseña correcta entra (y la respuesta es la misma de siempre).
    assert login(client, username, PASSWORD).status_code == 401

    # Pasado el bloqueo, entra y el contador vuelve a cero.
    set_user(user_id, locked_until=None)
    assert login(client, username, PASSWORD).status_code == 204
    assert read_user(user_id)[:2] == (0, False)


def test_a_success_resets_the_failure_count(company_mode, member):
    client = TestClient(app)
    user_id, username = member
    login(client, username, "otra frase incorrecta")
    assert read_user(user_id)[0] == 1
    assert login(client, username, PASSWORD).status_code == 204
    assert read_user(user_id)[0] == 0


def test_deactivated_users_cannot_log_in_or_keep_their_session(company_mode, member):
    user_id, username = member
    token = create_session(user_id)
    set_user(user_id, is_active=False)
    assert login(TestClient(app), username, PASSWORD).status_code == 401
    assert get_session_user(token) is None


def test_old_hashes_are_upgraded_after_a_successful_login(company_mode, member):
    user_id, username = member
    weak = PasswordHasher(time_cost=1, memory_cost=8 * 1024).hash(PASSWORD)
    set_user(user_id, password_hash=weak)
    assert login(TestClient(app), username, PASSWORD).status_code == 204
    upgraded = read_user(user_id)[2]
    assert upgraded != weak and "m=65536,t=3,p=4" in upgraded


def test_login_must_come_from_our_own_page(company_mode, member):
    response = login(TestClient(app), member[1], PASSWORD, origin="https://otro-sitio.example")
    assert response.status_code == 403


def test_login_replaces_a_previous_session(company_mode, member):
    client = TestClient(app)
    old = create_session(member[0])
    client.cookies.set("session", old)
    assert login(client, member[1], PASSWORD).status_code == 204
    assert get_session_user(old) is None  # nunca se reutiliza una sesión anterior al login


# --- Modos ---


def test_password_login_does_not_exist_in_portfolio_mode(member):
    assert login(TestClient(app), member[1], PASSWORD).status_code == 404


def test_github_login_does_not_exist_in_company_mode(company_mode):
    client = TestClient(app)
    assert client.get("/auth/github/login", follow_redirects=False).status_code == 404
    assert client.get("/auth/github/callback", follow_redirects=False).status_code == 404
    assert client.get("/auth/me").json() == {
        "authenticated": False,
        "mode": "empresa",
        "user": None,
    }


def test_github_sessions_do_not_count_in_company_mode(monkeypatch):
    with get_connection() as conn:
        user_id = conn.execute(
            """
            INSERT INTO users (github_id, login, organization_id)
            VALUES (-301, 'pytest-github', (SELECT id FROM organizations WHERE name = 'Demo'))
            RETURNING id
            """
        ).fetchone()[0]
    token = create_session(user_id)
    assert get_session_user(token) is not None  # en modo portfolio, la sesión de GitHub vale
    monkeypatch.setattr(settings, "app_mode", "empresa")
    assert get_session_user(token) is None  # en modo empresa, no
