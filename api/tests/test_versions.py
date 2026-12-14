"""Pruebas del historial de versiones (paso 5.6).

Solo usan documentos llamados "pytest-...", registrados para la empresa Demo (la del modo
portfolio). Se borran al terminar, con sus versiones (ver conftest.py).
"""

import uuid
from datetime import timedelta

import psycopg
import pytest
from fastapi.testclient import TestClient

import main
import versions
from config import settings
from database import get_connection

PREFIX = "pytest-"


def delete_test_versions() -> None:
    with get_connection() as conn:
        conn.execute("DELETE FROM document_versions WHERE document_name LIKE %s", (f"{PREFIX}%",))


@pytest.fixture
def doc_name(demo_document):
    delete_test_versions()
    yield demo_document
    delete_test_versions()


@pytest.fixture
def client() -> TestClient:
    return TestClient(main.app)


def internal_headers() -> dict:
    return {"X-API-Secret": settings.api_secret}


# --- Funciones ---


def test_auto_version_at_most_every_ten_minutes(doc_name):
    assert versions.save_auto_version_if_due(doc_name, b"v1") is True
    assert versions.save_auto_version_if_due(doc_name, b"v2") is False
    assert [v["kind"] for v in versions.list_versions(doc_name)] == ["auto"]


def test_auto_version_after_the_interval(doc_name, monkeypatch):
    versions.save_auto_version_if_due(doc_name, b"v1")
    monkeypatch.setattr(versions, "AUTO_INTERVAL", timedelta(0))
    assert versions.save_auto_version_if_due(doc_name, b"v2") is True
    assert len(versions.list_versions(doc_name)) == 2


def test_only_the_latest_versions_are_kept(doc_name, monkeypatch):
    monkeypatch.setattr(versions, "MAX_VERSIONS_PER_DOCUMENT", 3)
    ids = [versions.save_version(doc_name, b"x", "manual", None)["id"] for _ in range(5)]
    assert [v["id"] for v in versions.list_versions(doc_name)] == ids[:1:-1]


def test_versions_show_their_author(doc_name, test_user):
    # Primero la automática: si hay cualquier versión de menos de 10 minutos, no se crea otra.
    versions.save_auto_version_if_due(doc_name, b"y")
    versions.save_version(doc_name, b"x", "manual", test_user.id)
    manual, auto = versions.list_versions(doc_name)  # la más nueva primero
    assert manual["author"] == {"login": "usuario-de-prueba", "name": "Usuario de Prueba"}
    assert auto["author"] is None


def test_a_version_is_only_read_from_its_document(doc_name):
    version_id = versions.save_version(doc_name, b"contenido", "manual", None)["id"]
    assert versions.get_version_content(doc_name, version_id) == b"contenido"
    assert versions.get_version_content(f"{PREFIX}otro", version_id) is None


def test_unknown_kinds_are_rejected_by_the_database(doc_name):
    with pytest.raises(psycopg.errors.CheckViolation):
        versions.save_version(doc_name, b"x", "borrar-todo", None)  # type: ignore[arg-type]


# --- Rutas ---


def test_saving_a_document_creates_an_auto_version(doc_name, client):
    response = client.put(f"/documents/{doc_name}", content=b"estado", headers=internal_headers())
    assert response.status_code == 204
    assert [v["kind"] for v in versions.list_versions(doc_name)] == ["auto"]
    read = client.get(f"/documents/{doc_name}", headers=internal_headers())
    assert read.content == b"estado"


def test_unregistered_documents_are_not_saved(client):
    # Sin token no hay documento: el guardado no crea filas sin empresa.
    name = f"{PREFIX}{uuid.uuid4()}"
    response = client.put(f"/documents/{name}", content=b"estado", headers=internal_headers())
    assert response.status_code == 404
    assert versions.list_versions(name) == []


def test_a_registered_but_empty_document_loads_as_new(doc_name, client):
    # Recién registrado (contenido vacío): el sync lo tiene que abrir como documento nuevo.
    assert client.get(f"/documents/{doc_name}", headers=internal_headers()).status_code == 404


def test_internal_route_creates_manual_versions(doc_name, client, test_user):
    url = f"/documents/{doc_name}/versions"
    params = {"kind": "manual", "author_id": test_user.id}
    assert client.post(url, params=params, content=b"x").status_code == 401
    response = client.post(url, params=params, content=b"x", headers=internal_headers())
    assert response.status_code == 201
    assert versions.list_versions(doc_name)[0]["author"]["login"] == "usuario-de-prueba"


def test_internal_route_validates_its_input(doc_name, client, test_user):
    url = f"/documents/{doc_name}/versions"
    h = internal_headers()
    ok = {"kind": "manual", "author_id": test_user.id}
    assert client.post(url, params=ok, content=b"", headers=h).status_code == 400
    bad_kind = {**ok, "kind": "auto"}  # las automáticas solo las crea el PUT
    assert client.post(url, params=bad_kind, content=b"x", headers=h).status_code == 422
    no_author = {"kind": "manual"}
    assert client.post(url, params=no_author, content=b"x", headers=h).status_code == 422
    ghost = {**ok, "author_id": 999_999_999}
    assert client.post(url, params=ghost, content=b"x", headers=h).status_code == 400


def test_history_routes_for_the_browser(doc_name, client):
    version_id = versions.save_version(doc_name, b"bytes-de-yjs", "manual", None)["id"]
    listing = client.get(f"/history/{doc_name}")
    assert listing.status_code == 200
    assert listing.headers["cache-control"] == "no-store"
    assert [v["id"] for v in listing.json()] == [version_id]

    content = client.get(f"/history/{doc_name}/{version_id}")
    assert content.status_code == 200 and content.content == b"bytes-de-yjs"
    assert client.get(f"/history/{PREFIX}otro/{version_id}").status_code == 404
    # "..%2Fx" se parte en dos segmentos y "x" no es un número: 422. Lo importante: no da 200.
    assert client.get("/history/..%2Fx").status_code in (400, 404, 422)
    assert client.get("/history/a b").status_code == 400
