"""Pruebas de la lista de documentos (paso 5.8.1). Solo leen: no crean ni borran documentos."""

from fastapi.testclient import TestClient

from config import settings
from database import list_document_names
from main import app

client = TestClient(app)


def test_list_requires_the_api_secret():
    assert client.get("/documents").status_code == 401
    assert client.get("/documents", headers={"X-API-Secret": "incorrecta"}).status_code == 401


def test_list_returns_the_document_names():
    # El secreto se pasa directo en el pedido: nunca se guarda en una variable que pytest
    # pueda mostrar si la prueba falla.
    response = client.get("/documents", headers={"X-API-Secret": settings.api_secret})
    assert response.status_code == 200
    names = response.json()
    assert names == list_document_names()
    assert all(isinstance(name, str) for name in names)
