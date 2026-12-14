"""Empresas: cada una ve y edita solo sus documentos (paso 7.1).

Se crean dos empresas de prueba ("pytest-...") con un usuario cada una. Todo lo creado se
borra al terminar (ver conftest.py).
"""

import uuid

import pytest
from fastapi.testclient import TestClient

import versions
import ws_tokens
from config import settings
from database import DEMO_ORGANIZATION, create_tables, get_connection
from main import app
from organizations import claim_document, document_belongs_to, get_organization_id
from sessions import create_session, get_session_user


def new_test_document_name() -> str:
    return f"pytest-{uuid.uuid4()}"


def create_test_organization() -> int:
    with get_connection() as conn:
        row = conn.execute(
            "INSERT INTO organizations (name) VALUES (%s) RETURNING id",
            (f"pytest-org-{uuid.uuid4()}",),
        ).fetchone()
    return row[0]


def create_test_member(organization_id: int, github_id: int) -> int:
    with get_connection() as conn:
        row = conn.execute(
            """
            INSERT INTO users (github_id, login, organization_id)
            VALUES (%s, %s, %s) RETURNING id
            """,
            (github_id, f"pytest-user{-github_id}", organization_id),
        ).fetchone()
    return row[0]


@pytest.fixture
def two_companies():
    """Empresa A y empresa B, cada una con un cliente HTTP con la sesión de un usuario suyo."""
    org_a, org_b = create_test_organization(), create_test_organization()
    user_a = create_test_member(org_a, -101)
    user_b = create_test_member(org_b, -102)
    client_a, client_b = TestClient(app), TestClient(app)
    client_a.cookies.set("session", create_session(user_a))
    client_b.cookies.set("session", create_session(user_b))
    yield {"org_a": org_a, "org_b": org_b, "a": client_a, "b": client_b, "user_a": user_a}
    # Los usuarios se borran ya (sus sesiones también, en cascada); las empresas y documentos
    # de prueba, al final de todas las pruebas (conftest.py).
    with get_connection() as conn:
        conn.execute("DELETE FROM users WHERE id IN (%s, %s)", (user_a, user_b))


def ws_token(client: TestClient, doc: str):
    return client.get("/auth/ws-token", params={"doc": doc})


# --- Migración: los datos de antes quedan en "Demo" ---


def test_migration_is_repeatable_and_leaves_nothing_without_a_company():
    create_tables()  # correrla dos veces no rompe ni duplica nada
    create_tables()
    with get_connection() as conn:
        demos = conn.execute(
            "SELECT count(*) FROM organizations WHERE name = %s", (DEMO_ORGANIZATION,)
        ).fetchone()[0]
        orphan_docs = conn.execute(
            "SELECT count(*) FROM documents WHERE organization_id IS NULL"
        ).fetchone()[0]
        orphan_users = conn.execute(
            "SELECT count(*) FROM users WHERE organization_id IS NULL"
        ).fetchone()[0]
    assert (demos, orphan_docs, orphan_users) == (1, 0, 0)


def test_github_users_belong_to_demo(test_user):
    assert test_user.organization_id == get_organization_id(DEMO_ORGANIZATION)


# --- Registro de documentos ---


def test_a_document_belongs_to_the_first_company_that_opens_it(two_companies):
    doc = new_test_document_name()
    assert claim_document(doc, two_companies["org_a"]) is True
    assert claim_document(doc, two_companies["org_a"]) is True  # la misma empresa, de nuevo
    assert claim_document(doc, two_companies["org_b"]) is False  # otra empresa: no
    assert document_belongs_to(doc, two_companies["org_a"])
    assert not document_belongs_to(doc, two_companies["org_b"])


# --- Conexión al sync: el token solo sale para documentos de la propia empresa ---


def test_each_company_gets_tokens_only_for_its_documents(two_companies):
    doc = new_test_document_name()
    response = ws_token(two_companies["a"], doc)
    assert response.status_code == 200
    claims = ws_tokens.read_ws_token(response.json()["token"], api_secret=settings.api_secret)
    assert claims["doc"] == doc and claims["sub"] == f"user:{two_companies['user_a']}"

    # B no recibe token para el documento de A: 404, igual que si no existiera.
    assert ws_token(two_companies["b"], doc).status_code == 404
    # Y A puede volver a entrar.
    assert ws_token(two_companies["a"], doc).status_code == 200


def test_guests_in_portfolio_mode_cannot_open_company_documents(two_companies):
    doc = new_test_document_name()
    assert ws_token(two_companies["a"], doc).status_code == 200
    guest = TestClient(app)
    assert ws_token(guest, doc).status_code == 404  # el invitado es de "Demo"
    # Un documento nuevo sí lo abre (queda en "Demo", como antes de la etapa 7).
    assert ws_token(guest, new_test_document_name()).status_code == 200


def test_guests_get_nothing_in_company_mode(monkeypatch):
    monkeypatch.setattr(settings, "app_mode", "empresa")
    guest = TestClient(app)
    doc = new_test_document_name()
    assert ws_token(guest, doc).status_code == 401
    assert guest.get(f"/history/{doc}").status_code == 401
    # Y no quedó registrado ningún documento.
    assert not document_belongs_to(doc, get_organization_id(DEMO_ORGANIZATION))


# --- Historial: tampoco se ve el de otra empresa ---


def test_history_is_visible_only_to_the_owner_company(two_companies):
    doc = new_test_document_name()
    assert ws_token(two_companies["a"], doc).status_code == 200
    version_id = versions.save_version(doc, b"contenido de A", "manual", None)["id"]

    a, b = two_companies["a"], two_companies["b"]
    assert [v["id"] for v in a.get(f"/history/{doc}").json()] == [version_id]
    assert a.get(f"/history/{doc}/{version_id}").content == b"contenido de A"

    assert b.get(f"/history/{doc}").status_code == 404
    assert b.get(f"/history/{doc}/{version_id}").status_code == 404
    assert TestClient(app).get(f"/history/{doc}").status_code == 404  # invitado de "Demo"


def test_session_user_knows_its_company(two_companies):
    cookie = two_companies["a"].cookies["session"]
    assert get_session_user(cookie).organization_id == two_companies["org_a"]
