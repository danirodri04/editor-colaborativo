"""Pruebas del token para el sync (paso 5.5).

Las pruebas de funciones usan una clave inventada. Las de la ruta verifican con la clave real,
pero el secreto nunca aparece dentro de un `assert` (pytest muestra esos valores si fallan).
"""

import base64
import json
import time

import jwt
import pytest
from fastapi.testclient import TestClient

import ws_tokens
from config import settings
from main import app
from sessions import create_session

FAKE_SECRET = "clave-inventada-solo-para-pruebas-0123456789"


def b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


# --- Derivación de la clave (vectores oficiales de la RFC 5869) ---


def test_hkdf_matches_rfc5869_test_case_1():
    okm = ws_tokens.hkdf_sha256(
        bytes([0x0B] * 22), bytes(range(0xF0, 0xFA)), length=42, salt=bytes(range(0x0D))
    )
    assert okm.hex() == (
        "3cb25f25faacd57a90434f64d0362f2a2d2d0a90cf1a5a4c5db02d56ecc4c5bf34007208d5b887185865"
    )


def test_hkdf_matches_rfc5869_test_case_3_without_salt_or_info():
    okm = ws_tokens.hkdf_sha256(bytes([0x0B] * 22), b"", length=42)
    assert okm.hex() == (
        "8da4e775a563c18f715f802a063c5a31b8a11f5c5ee1879ec3454e5f3c738d2d9d201395faa4b61a96c8"
    )


def test_signing_key_is_32_bytes_and_differs_from_the_secret():
    key = ws_tokens.signing_key(FAKE_SECRET)
    assert len(key) == 32
    assert key != FAKE_SECRET.encode()[:32]


# --- Crear y verificar ---


def test_guest_token_has_the_expected_claims():
    token = ws_tokens.create_ws_token(api_secret=FAKE_SECRET, document_name="abc-1", user=None)
    claims = ws_tokens.read_ws_token(token, api_secret=FAKE_SECRET)
    assert claims["sub"] == "guest"
    assert claims["doc"] == "abc-1"
    assert claims["iss"] == "editor-api" and claims["aud"] == "editor-sync"
    assert claims["exp"] - claims["iat"] == 60
    assert "login" not in claims


def test_user_token_identifies_the_user(test_user):
    token = ws_tokens.create_ws_token(api_secret=FAKE_SECRET, document_name="abc-1", user=test_user)
    claims = ws_tokens.read_ws_token(token, api_secret=FAKE_SECRET)
    assert claims["sub"] == f"user:{test_user.id}"
    assert claims["login"] == "usuario-de-prueba"


def test_expired_token_is_rejected(monkeypatch):
    real_time = time.time
    monkeypatch.setattr(ws_tokens.time, "time", lambda: real_time() - 120)
    token = ws_tokens.create_ws_token(api_secret=FAKE_SECRET, document_name="abc", user=None)
    monkeypatch.setattr(ws_tokens.time, "time", real_time)
    with pytest.raises(jwt.ExpiredSignatureError):
        ws_tokens.read_ws_token(token, api_secret=FAKE_SECRET)


def test_token_signed_with_another_secret_is_rejected():
    token = ws_tokens.create_ws_token(
        api_secret="otra-clave-inventada-0123456789abcdef", document_name="abc", user=None
    )
    with pytest.raises(jwt.InvalidSignatureError):
        ws_tokens.read_ws_token(token, api_secret=FAKE_SECRET)


def test_token_signed_with_the_raw_secret_is_rejected():
    # Alguien que firme con API_SECRET directo (sin derivar) no pasa.
    now = int(time.time())
    claims = {"iss": "editor-api", "aud": "editor-sync", "iat": now, "exp": now + 60}
    token = jwt.encode({**claims, "sub": "guest", "doc": "abc"}, FAKE_SECRET, algorithm="HS256")
    with pytest.raises(jwt.InvalidSignatureError):
        ws_tokens.read_ws_token(token, api_secret=FAKE_SECRET)


def test_unsigned_token_with_alg_none_is_rejected():
    now = int(time.time())
    header = b64url(json.dumps({"alg": "none", "typ": "JWT"}).encode())
    payload = b64url(
        json.dumps(
            {
                "iss": "editor-api",
                "aud": "editor-sync",
                "iat": now,
                "exp": now + 60,
                "sub": "user:1",
                "doc": "abc",
            }
        ).encode()
    )
    with pytest.raises(jwt.InvalidAlgorithmError):
        ws_tokens.read_ws_token(f"{header}.{payload}.", api_secret=FAKE_SECRET)


def test_document_names_are_validated():
    assert ws_tokens.is_valid_document_name("1b4e28ba-2fa1-11d2-883f-0016d3cca427")
    assert ws_tokens.is_valid_document_name("documento-de-prueba")
    for bad in ["", "a/b", "../x", "a b", "a" * 65, "doc?x=1", "ñandú"]:
        assert not ws_tokens.is_valid_document_name(bad), bad


# --- Ruta GET /auth/ws-token ---

# Documento de prueba (se registra para "Demo" al pedir el token y se borra al terminar).
DOC = "pytest-ws-token"


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


def claims_from(response) -> dict:
    # La clave real se usa acá, fuera de cualquier assert.
    return ws_tokens.read_ws_token(response.json()["token"], api_secret=settings.api_secret)


def test_route_gives_a_guest_token_without_session(client):
    response = client.get("/auth/ws-token", params={"doc": DOC})
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-store"
    claims = claims_from(response)
    assert claims["sub"] == "guest" and claims["doc"] == DOC


def test_route_gives_a_user_token_with_session(client, test_user):
    client.cookies.set("session", create_session(test_user.id))
    claims = claims_from(client.get("/auth/ws-token", params={"doc": DOC}))
    assert claims["sub"] == f"user:{test_user.id}"


def test_route_treats_a_tampered_session_as_guest(client):
    client.cookies.set("session", "cookie-inventada")
    claims = claims_from(client.get("/auth/ws-token", params={"doc": DOC}))
    assert claims["sub"] == "guest"


def test_route_rejects_invalid_document_names(client):
    assert client.get("/auth/ws-token", params={"doc": "../x"}).status_code == 400
    assert client.get("/auth/ws-token", params={"doc": "a" * 65}).status_code == 422
    assert client.get("/auth/ws-token").status_code == 422


def test_api_secret_is_long_enough_to_derive_the_key():
    # Un secreto corto haría adivinable la clave. Solo se muestra True/False, nunca el valor.
    long_enough = len(settings.api_secret) >= 32
    assert long_enough, "API_SECRET debería tener al menos 32 caracteres"
