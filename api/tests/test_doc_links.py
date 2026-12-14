"""Abrir un link nunca crea un documento: solo se crean con POST /doc (desde nuestra página).

Los documentos que se crean acá los borra la fixture `new_document` (o la prueba misma).
"""

import uuid

import pytest
from fastapi.testclient import TestClient

from config import settings
from database import document_exists, get_connection, get_document
from main import app

client = TestClient(app)


def our_page() -> dict:
    return {"Origin": settings.app_url}


def internal_headers() -> dict:
    # El secreto se pasa directo en el pedido, nunca en una variable que pytest pueda mostrar.
    return {"X-API-Secret": settings.api_secret}


@pytest.fixture
def missing_name() -> str:
    name = str(uuid.uuid4())
    assert not document_exists(name)
    return name


def test_creating_a_document_returns_a_server_generated_name():
    response = client.post("/doc", headers=our_page())
    name = response.json()["name"]
    try:
        assert response.status_code == 201
        assert response.headers["cache-control"] == "no-store"
        assert str(uuid.UUID(name)) == name  # un UUID que eligió el servidor
        assert document_exists(name)
        assert client.get(f"/doc/{name}").status_code == 200
    finally:
        with get_connection() as conn:
            conn.execute("DELETE FROM documents WHERE name = %s", (name,))


def test_creating_needs_our_page_as_origin():
    assert client.post("/doc").status_code == 403
    assert client.post("/doc", headers={"Origin": "https://otro-sitio.example"}).status_code == 403


def test_a_missing_document_is_not_found_and_is_not_created(missing_name):
    assert client.get(f"/doc/{missing_name}").status_code == 404
    assert client.get("/auth/ws-token", params={"doc": missing_name}).status_code == 404
    assert not document_exists(missing_name)


def test_saving_never_creates_a_document(missing_name):
    url = f"/documents/{missing_name}"
    response = client.put(url, content=b"estado", headers=internal_headers())
    assert response.status_code == 404
    assert not document_exists(missing_name)


def test_a_new_document_loads_as_empty_and_then_keeps_its_content(new_document):
    name = new_document()
    # Recién creado: para el sync es "nuevo" (404), así lo arranca vacío.
    assert client.get(f"/documents/{name}", headers=internal_headers()).status_code == 404
    assert client.get("/auth/ws-token", params={"doc": name}).status_code == 200
    saved = client.put(f"/documents/{name}", content=b"estado", headers=internal_headers())
    assert saved.status_code == 204
    assert get_document(name) == b"estado"


def test_invalid_names_are_not_found():
    assert client.get("/doc/no-válido!").status_code == 404
    assert client.get(f"/doc/{'a' * 65}").status_code == 404
