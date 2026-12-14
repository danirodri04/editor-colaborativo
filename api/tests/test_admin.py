"""Administración (paso 7.3): comando de consola y pantalla del administrador de cada empresa.

Contraseñas inventadas, solo para estas pruebas. Empresas y usuarios se llaman "pytest-..." y
se borran al terminar (conftest.py).
"""

import argparse
import io
import uuid
from dataclasses import dataclass
from urllib.parse import quote

import pytest
from fastapi.testclient import TestClient

import main
import manage
import org_users
from config import settings
from database import get_connection
from main import app
from organizations import claim_document
from sessions import create_session, get_session_user

ADMIN_PASSWORD = "frase del administrador"  # inventada
MEMBER_PASSWORD = "frase de la persona miembro"  # inventada
NEW_PASSWORD = "frase nueva puesta por el admin"  # inventada


@dataclass
class Company:
    org_id: int
    admin_id: int
    admin_username: str
    member_id: int
    member_username: str


def make_company() -> Company:
    suffix = uuid.uuid4().hex[:8]
    admin_username, member_username = f"pytest-adm-{suffix}", f"pytest-mem-{suffix}"
    org_id = org_users.create_organization_with_admin(
        f"pytest-org-{suffix}", admin_username, "Admin de Prueba", ADMIN_PASSWORD
    )
    member_id = org_users.create_user(org_id, member_username, "Miembro", MEMBER_PASSWORD)
    with get_connection() as conn:
        admin_id = conn.execute(
            "SELECT id FROM users WHERE username = %s", (admin_username,)
        ).fetchone()[0]
    return Company(org_id, admin_id, admin_username, member_id, member_username)


@pytest.fixture
def company_mode(monkeypatch):
    monkeypatch.setattr(settings, "app_mode", "empresa")


@pytest.fixture
def companies(company_mode) -> tuple[Company, Company]:
    return make_company(), make_company()


def client_for(user_id: int) -> TestClient:
    client = TestClient(app, headers={"Origin": settings.app_url})
    client.cookies.set("session", create_session(user_id))
    return client


def can_log_in(username: str, password: str) -> bool:
    response = TestClient(app).post(
        "/auth/login",
        json={"username": username, "password": password},
        headers={"Origin": settings.app_url},
    )
    return response.status_code == 204


def is_active(user_id: int) -> bool:
    with get_connection() as conn:
        return conn.execute("SELECT is_active FROM users WHERE id = %s", (user_id,)).fetchone()[0]


# --- Comando de consola ---


def fake_input(*answers: str):
    """Reemplaza a getpass: devuelve las respuestas en orden (como si alguien las tipeara)."""
    pending = list(answers)
    return lambda prompt: pending.pop(0)


def console_args(company: str, admin: str) -> argparse.Namespace:
    return argparse.Namespace(empresa=company, admin=admin, nombre="Ana")


def test_console_creates_company_and_admin_without_showing_the_password(company_mode, capsys):
    suffix = uuid.uuid4().hex[:8]
    args = console_args(f"pytest-org-cli-{suffix}", f"pytest-cli-{suffix}")
    # Primero una corta, después dos que no coinciden, y al final una válida dos veces.
    read = fake_input("corta", ADMIN_PASSWORD, "otra cosa", ADMIN_PASSWORD, ADMIN_PASSWORD)
    assert manage.create_company(args, read) == 0
    output = capsys.readouterr()
    shown = output.out + output.err
    assert "al menos 12" in shown and "No coinciden" in shown
    assert ADMIN_PASSWORD not in shown  # la contraseña nunca se muestra
    assert can_log_in(f"pytest-cli-{suffix}", ADMIN_PASSWORD)
    with get_connection() as conn:
        role = conn.execute(
            "SELECT role FROM users WHERE username = %s", (f"pytest-cli-{suffix}",)
        ).fetchone()[0]
    assert role == "admin"


def test_console_can_read_the_password_from_stdin(company_mode, capsys, monkeypatch):
    suffix = uuid.uuid4().hex[:8]
    args = console_args(f"pytest-org-stdin-{suffix}", f"pytest-stdin-{suffix}")
    args.password_stdin = True
    monkeypatch.setattr("sys.stdin", io.StringIO(ADMIN_PASSWORD + "\n"))
    assert manage.create_company(args) == 0
    output = capsys.readouterr()
    assert ADMIN_PASSWORD not in output.out + output.err
    assert can_log_in(f"pytest-stdin-{suffix}", ADMIN_PASSWORD)
    # Una contraseña corta por stdin no crea nada.
    args = console_args(f"pytest-org-stdin2-{suffix}", f"pytest-stdin2-{suffix}")
    args.password_stdin = True
    monkeypatch.setattr("sys.stdin", io.StringIO("corta\n"))
    assert manage.create_company(args) == 1
    assert "al menos 12" in capsys.readouterr().err


def test_console_does_not_create_half_a_company(company_mode, capsys):
    taken = make_company()
    name = f"pytest-org-half-{uuid.uuid4().hex[:8]}"
    # El usuario ya existe: no se crea ni el usuario ni la empresa.
    args = console_args(name, taken.admin_username)
    assert manage.create_company(args, fake_input(ADMIN_PASSWORD, ADMIN_PASSWORD)) == 1
    assert "ya existe" in capsys.readouterr().err
    with get_connection() as conn:
        assert (
            conn.execute("SELECT 1 FROM organizations WHERE name = %s", (name,)).fetchone() is None
        )


# --- Quién puede entrar a la administración ---


def test_only_admins_of_company_mode_can_use_it(companies, monkeypatch):
    first, _ = companies
    assert TestClient(app).get("/org/users").status_code == 401
    assert client_for(first.member_id).get("/org/users").status_code == 403
    assert client_for(first.admin_id).get("/org/users").status_code == 200
    monkeypatch.setattr(settings, "app_mode", "portfolio")
    assert client_for(first.admin_id).get("/org/users").status_code == 404


def test_changes_must_come_from_our_own_page(companies):
    first, _ = companies
    client = client_for(first.admin_id)
    client.headers["Origin"] = "https://otro-sitio.example"
    body = {"username": "pytest-x-origin", "password": NEW_PASSWORD}
    assert client.post("/org/users", json=body).status_code == 403
    assert client.post(f"/org/users/{first.member_id}/deactivate").status_code == 403
    assert is_active(first.member_id)


# --- Listar y crear ---


def test_admin_sees_only_the_users_of_their_company(companies):
    first, second = companies
    users = client_for(first.admin_id).get("/org/users").json()
    assert {u["username"] for u in users} == {first.admin_username, first.member_username}
    me = next(u for u in users if u["username"] == first.admin_username)
    assert me["is_self"] is True and me["role"] == "admin"
    assert all("password" not in key for u in users for key in u)  # nada de hashes
    assert second.member_username not in str(users)


def test_admin_creates_a_user_who_can_log_in(companies):
    first, _ = companies
    username = f"pytest-new-{uuid.uuid4().hex[:8]}"
    body = {"username": username.upper(), "name": "Nueva", "password": NEW_PASSWORD}
    response = client_for(first.admin_id).post("/org/users", json=body)
    assert response.status_code == 201
    assert can_log_in(username, NEW_PASSWORD)
    with get_connection() as conn:
        org, role = conn.execute(
            "SELECT organization_id, role FROM users WHERE username = %s", (username,)
        ).fetchone()
    assert org == first.org_id and role == "member"  # queda en la empresa del admin


@pytest.mark.parametrize(
    ("body", "message"),
    [
        ({"username": "ab", "password": NEW_PASSWORD}, "3 a 40"),
        ({"username": "con espacio", "password": NEW_PASSWORD}, "3 a 40"),
        ({"username": "pytest-corta", "password": "corta"}, "al menos 12"),
    ],
)
def test_invalid_new_users_are_rejected(companies, body, message):
    response = client_for(companies[0].admin_id).post("/org/users", json=body)
    assert response.status_code == 400 and message in response.json()["detail"]


def test_usernames_are_unique_across_companies(companies):
    first, second = companies
    body = {"username": second.member_username, "password": NEW_PASSWORD}
    response = client_for(first.admin_id).post("/org/users", json=body)
    assert response.status_code == 400 and "ya existe" in response.json()["detail"]


# --- Dar de baja ---


def test_deactivating_closes_the_sessions_and_blocks_the_login(companies):
    first, _ = companies
    session = create_session(first.member_id)
    response = client_for(first.admin_id).post(f"/org/users/{first.member_id}/deactivate")
    assert response.status_code == 204
    assert get_session_user(session) is None
    assert not can_log_in(first.member_username, MEMBER_PASSWORD)


def test_admin_cannot_deactivate_users_of_another_company(companies):
    first, second = companies
    response = client_for(first.admin_id).post(f"/org/users/{second.member_id}/deactivate")
    assert response.status_code == 404  # como si no existiera
    assert is_active(second.member_id)


def test_admin_cannot_deactivate_themselves(companies):
    first, _ = companies
    response = client_for(first.admin_id).post(f"/org/users/{first.admin_id}/deactivate")
    assert response.status_code == 400
    assert is_active(first.admin_id)


# --- Restablecer la contraseña ---


def test_reset_password_unlocks_and_closes_sessions(companies):
    first, _ = companies
    session = create_session(first.member_id)
    with get_connection() as conn:
        conn.execute(
            "UPDATE users SET failed_logins = 5, locked_until = now() + interval '15 minutes' "
            "WHERE id = %s",
            (first.member_id,),
        )
    response = client_for(first.admin_id).post(
        f"/org/users/{first.member_id}/password", json={"password": NEW_PASSWORD}
    )
    assert response.status_code == 204
    assert get_session_user(session) is None
    assert not can_log_in(first.member_username, MEMBER_PASSWORD)
    assert can_log_in(first.member_username, NEW_PASSWORD)  # y ya no está bloqueada


def test_admin_cannot_reset_passwords_of_another_company(companies):
    first, second = companies
    response = client_for(first.admin_id).post(
        f"/org/users/{second.member_id}/password", json={"password": NEW_PASSWORD}
    )
    assert response.status_code == 404
    assert can_log_in(second.member_username, MEMBER_PASSWORD)
    assert not can_log_in(second.member_username, NEW_PASSWORD)


def test_reset_password_follows_the_rules(companies):
    first, _ = companies
    response = client_for(first.admin_id).post(
        f"/org/users/{first.member_id}/password", json={"password": "corta"}
    )
    assert response.status_code == 400


# --- Mis documentos (paso 7.4) ---


def internal_headers(title: str | None = None) -> dict:
    # La clave interna sale de la configuración y nunca se imprime.
    headers = {"X-API-Secret": settings.api_secret, "Content-Type": "application/octet-stream"}
    if title is not None:
        headers["X-Document-Title"] = quote(title)
    return headers


def write(name: str, content: bytes = b"\x01contenido", title: str | None = None) -> int:
    response = TestClient(app).put(
        f"/documents/{name}", content=content, headers=internal_headers(title)
    )
    return response.status_code


def stored_title(name: str) -> str | None:
    with get_connection() as conn:
        return conn.execute("SELECT title FROM documents WHERE name = %s", (name,)).fetchone()[0]


def new_document(org_id: int) -> str:
    name = f"pytest-doc-{uuid.uuid4()}"
    assert claim_document(name, org_id)
    return name


def test_the_sync_saves_the_title_with_the_content(companies):
    name = new_document(companies[0].org_id)
    assert write(name, title="Presupuesto 2027 · versión ñ") == 204
    assert stored_title(name) == "Presupuesto 2027 · versión ñ"
    assert write(name) == 204  # sin título (un sync viejo): queda el anterior
    assert stored_title(name) == "Presupuesto 2027 · versión ñ"


def test_titles_are_cleaned():
    assert main.clean_title(None) is None
    assert main.clean_title(quote("  Hola\n\tmundo\x00 ")) == "Hola mundo"
    assert main.clean_title(quote("x" * 500)) == "x" * main.MAX_TITLE_LENGTH
    assert main.clean_title("%E0%A4%A") is not None  # mal codificado: no rompe


def test_members_see_only_the_documents_of_their_company(companies):
    first, second = companies
    mine = new_document(first.org_id)
    write(mine, title="Documento de la primera")
    never_written = new_document(first.org_id)
    other = new_document(second.org_id)
    write(other, title="Secreto de la segunda")

    response = client_for(first.member_id).get("/org/documents")
    assert response.status_code == 200
    names = [doc["name"] for doc in response.json()]
    assert mine in names
    assert never_written not in names  # registrado pero vacío: todavía no es un documento
    assert other not in names and "Secreto de la segunda" not in response.text
    doc = next(doc for doc in response.json() if doc["name"] == mine)
    assert doc["title"] == "Documento de la primera" and doc["updated_at"]

    assert client_for(second.member_id).get("/org/documents").json()[0]["name"] == other


def test_the_newest_documents_come_first(companies):
    first, _ = companies
    old, new = new_document(first.org_id), new_document(first.org_id)
    write(old)
    write(new)
    names = [doc["name"] for doc in client_for(first.member_id).get("/org/documents").json()]
    assert names.index(new) < names.index(old)


def test_document_list_needs_a_session_in_company_mode(companies, monkeypatch):
    assert TestClient(app).get("/org/documents").status_code == 401
    monkeypatch.setattr(settings, "app_mode", "portfolio")
    # En portfolio no hay lista: los documentos se comparten por link, no se listan.
    assert client_for(companies[0].member_id).get("/org/documents").status_code == 404


# --- Abrir documentos en modo empresa (revisión del 7.4) ---


def ws_token(client: TestClient, name: str):
    return client.get("/auth/ws-token", params={"doc": name})


def document_exists(name: str) -> bool:
    with get_connection() as conn:
        return (
            conn.execute("SELECT 1 FROM documents WHERE name = %s", (name,)).fetchone() is not None
        )


def test_opening_a_missing_document_does_not_create_it(companies):
    # El caso del link a un documento borrado: antes se volvía a crear para quien lo abría.
    client = client_for(companies[1].admin_id)
    name = f"pytest-borrado-{uuid.uuid4()}"
    assert client.get(f"/org/documents/{name}").status_code == 404
    response = ws_token(client, name)
    assert response.status_code == 404 and "token" not in response.json()
    assert not document_exists(name)


def test_documents_of_another_company_say_no_access_and_give_no_token(companies):
    first, second = companies
    name = new_document(first.org_id)
    write(name, title="Solo de la primera")
    outsider = client_for(second.admin_id)
    access = outsider.get(f"/org/documents/{name}")
    assert access.status_code == 403
    assert access.json()["detail"] == "No tenés acceso a este documento"
    token = ws_token(outsider, name)
    assert token.status_code == 403 and "token" not in token.json()
    assert "Solo de la primera" not in access.text + token.text
    # Su dueña sí entra.
    owner = client_for(first.member_id)
    assert owner.get(f"/org/documents/{name}").status_code == 200
    assert ws_token(owner, name).status_code == 200


def test_new_documents_are_created_by_the_server_for_the_company(companies):
    first, second = companies
    client = client_for(first.member_id)
    response = client.post("/org/documents")
    assert response.status_code == 201
    name = response.json()["name"]
    uuid.UUID(name)  # nombre generado por el servidor
    with get_connection() as conn:
        org = conn.execute(
            "SELECT organization_id FROM documents WHERE name = %s", (name,)
        ).fetchone()[0]
    assert org == first.org_id
    assert ws_token(client, name).status_code == 200
    assert ws_token(client_for(second.member_id), name).status_code == 403
    with get_connection() as conn:  # nombre UUID: se borra acá (no empieza con "pytest-")
        conn.execute("DELETE FROM documents WHERE name = %s", (name,))


def test_creating_documents_needs_a_session_and_our_page(companies):
    assert TestClient(app).post("/org/documents").status_code == 401
    client = client_for(companies[0].member_id)
    client.headers["Origin"] = "https://otro-sitio.example"
    assert client.post("/org/documents").status_code == 403


def test_invalid_document_names_are_not_found(companies):
    client = client_for(companies[0].member_id)
    assert client.get("/org/documents/no%20vale").status_code == 404
