"""Pruebas del flujo de login completo (paso 5.4.4).

GitHub se reemplaza por funciones falsas (monkeypatch): así se prueba todo nuestro código
sin red y sin una cuenta real. El login real se prueba a mano en el navegador.
"""

from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient

import oauth
from config import settings
from database import get_connection
from main import app
from oauth import GitHubError, GitHubProfile, code_challenge_for
from sessions import create_session, get_session_user, hash_token

FAKE_PROFILE = GitHubProfile(
    github_id=-2,  # negativo: usuario de prueba (se borra al terminar)
    login="octo-prueba",
    name="Octo Prueba",
    avatar_url="https://avatars.githubusercontent.com/u/1",
)


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture
def fake_github(monkeypatch):
    """Simula a GitHub y anota con qué datos lo llamamos.

    Nunca se guarda el client_secret: pytest muestra estos datos cuando una prueba falla.
    Solo se anota si era el correcto (True/False).
    """
    calls = {}

    def fake_exchange(**kwargs):
        calls["exchange"] = {
            "code": kwargs["code"],
            "code_verifier": kwargs["code_verifier"],
            "redirect_uri": kwargs["redirect_uri"],
            "secret_ok": kwargs["client_secret"]
            == settings.github_client_secret.get_secret_value(),
        }
        if kwargs["code"] != "code-valido":
            raise GitHubError("bad_verification_code")
        return "token-de-github"

    def fake_fetch(access_token):
        calls["fetch_token"] = access_token
        return FAKE_PROFILE

    monkeypatch.setattr(oauth, "exchange_code_for_token", fake_exchange)
    monkeypatch.setattr(oauth, "fetch_github_profile", fake_fetch)
    return calls


def set_cookie_headers(response) -> list[str]:
    return response.headers.get_list("set-cookie")


def start_login(client: TestClient, next_path: str = "/doc/abc"):
    response = client.get("/auth/github/login", params={"next": next_path}, follow_redirects=False)
    assert response.status_code == 302
    return response


def finish_login(client: TestClient, code: str = "code-valido", state: str | None = None):
    state = state if state is not None else client.cookies["oauth_state"]
    return client.get(
        "/auth/github/callback", params={"code": code, "state": state}, follow_redirects=False
    )


def logout(client: TestClient, origin: str | None = settings.app_url):
    headers = {"Origin": origin} if origin else {}
    return client.post("/auth/logout", headers=headers)


# --- Inicio del login ---


def test_login_redirects_to_github_with_state_and_pkce(client):
    response = start_login(client)
    location = urlparse(response.headers["location"])
    query = parse_qs(location.query)

    assert location.netloc == "github.com"
    assert query["client_id"] == [settings.github_client_id]
    assert query["redirect_uri"] == [f"{settings.app_url}/api/auth/github/callback"]
    assert query["state"] == [client.cookies["oauth_state"]]
    assert query["code_challenge"] == [code_challenge_for(client.cookies["oauth_verifier"])]
    assert response.headers["cache-control"] == "no-store"


def test_login_cookies_are_private_and_short_lived(client):
    response = start_login(client)
    cookies = set_cookie_headers(response)
    assert len(cookies) == 3
    for cookie in cookies:
        assert "httponly" in cookie.lower()
        assert "samesite=lax" in cookie.lower()
        assert "max-age=600" in cookie.lower()


def test_client_secret_never_leaves_the_server(client):
    response = start_login(client)
    secret = settings.github_client_secret.get_secret_value()
    assert secret not in response.headers["location"]
    assert all(secret not in cookie for cookie in set_cookie_headers(response))


# --- Vuelta de GitHub ---


def test_successful_login_creates_a_session(client, fake_github):
    start_login(client, "/doc/abc")
    verifier = client.cookies["oauth_verifier"]
    response = finish_login(client)

    assert response.status_code == 303
    assert response.headers["location"] == f"{settings.app_url}/doc/abc"
    # Mandamos a GitHub el verifier correcto y la misma redirect_uri.
    assert fake_github["exchange"]["code_verifier"] == verifier
    assert fake_github["exchange"]["redirect_uri"] == f"{settings.app_url}/api/auth/github/callback"
    assert fake_github["exchange"]["secret_ok"] is True

    session_cookie = [c for c in set_cookie_headers(response) if c.startswith("session=")]
    assert len(session_cookie) == 1
    assert "httponly" in session_cookie[0].lower()
    assert "samesite=lax" in session_cookie[0].lower()
    assert f"max-age={7 * 24 * 60 * 60}" in session_cookie[0].lower()

    me = client.get("/auth/me").json()
    assert me == {
        "authenticated": True,
        "mode": "portfolio",
        "user": {
            "login": "octo-prueba",
            "name": "Octo Prueba",
            "avatar_url": "https://avatars.githubusercontent.com/u/1",
            "role": "member",
            "organization": "Demo",  # los usuarios de GitHub son de "Demo"
        },
    }


def test_github_token_is_not_stored(client, fake_github):
    start_login(client)
    finish_login(client)
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT count(*) FROM sessions WHERE token_hash = %s OR token_hash = %s",
            ("token-de-github", hash_token("token-de-github")),
        ).fetchone()[0]
    assert rows == 0


def test_login_cookies_are_deleted_after_the_callback(client, fake_github):
    start_login(client)
    finish_login(client)
    for name in ("oauth_state", "oauth_verifier", "oauth_next"):
        assert name not in client.cookies


def test_wrong_state_is_rejected(client, fake_github):
    start_login(client)
    response = finish_login(client, state="state-de-un-atacante")
    assert response.headers["location"] == f"{settings.app_url}/?login=error"
    assert "exchange" not in fake_github  # ni siquiera se llama a GitHub
    assert client.get("/auth/me").json()["authenticated"] is False


def test_callback_without_login_cookies_is_rejected(client, fake_github):
    # Alguien llega directo al callback sin haber empezado el login en este navegador.
    response = client.get(
        "/auth/github/callback",
        params={"code": "code-valido", "state": "x"},
        follow_redirects=False,
    )
    assert response.headers["location"] == f"{settings.app_url}/?login=error"
    assert "exchange" not in fake_github


def test_user_cancelled_on_github(client, fake_github):
    start_login(client)
    response = client.get(
        "/auth/github/callback",
        params={"error": "access_denied", "state": client.cookies["oauth_state"]},
        follow_redirects=False,
    )
    assert response.headers["location"] == f"{settings.app_url}/?login=error"


def test_github_rejecting_the_code_is_handled(client, fake_github):
    start_login(client)
    response = finish_login(client, code="code-vencido")
    assert response.headers["location"] == f"{settings.app_url}/?login=error"
    assert client.get("/auth/me").json()["authenticated"] is False


def test_open_redirect_is_blocked(client, fake_github):
    start_login(client, next_path="https://sitio-malicioso.com")
    response = finish_login(client)
    assert response.headers["location"] == f"{settings.app_url}/"


def test_login_replaces_a_previous_session(client, fake_github):
    start_login(client)
    finish_login(client)
    first_token = client.cookies["session"]
    start_login(client)
    finish_login(client)
    assert client.cookies["session"] != first_token
    assert get_session_user(first_token) is None  # la anterior se cerró


# --- /auth/me con sesiones inválidas ---


def test_guest_without_cookie(client):
    response = client.get("/auth/me")
    assert response.json() == {"authenticated": False, "mode": "portfolio", "user": None}
    assert response.headers["cache-control"] == "no-store"


def test_tampered_cookie_is_treated_as_guest_and_cleared(client, fake_github):
    start_login(client)
    finish_login(client)
    token = client.cookies["session"]
    # clear(): si no, el cliente de prueba manda las dos cookies (la original y la alterada).
    client.cookies.clear()
    client.cookies.set("session", token[:-1] + ("A" if token[-1] != "A" else "B"))
    response = client.get("/auth/me")
    assert response.json()["authenticated"] is False
    assert any(c.startswith("session=") for c in set_cookie_headers(response))  # la borra


def test_expired_session_is_treated_as_guest(client, test_user):
    token = create_session(test_user.id)
    with get_connection() as conn:
        conn.execute(
            "UPDATE sessions SET expires_at = now() - interval '1 second' WHERE token_hash = %s",
            (hash_token(token),),
        )
    client.cookies.set("session", token)
    assert client.get("/auth/me").json()["authenticated"] is False


# --- Cierre de sesión ---


def test_logout_closes_the_session_for_real(client, fake_github):
    start_login(client)
    finish_login(client)
    token = client.cookies["session"]

    response = logout(client)
    assert response.status_code == 204
    assert get_session_user(token) is None  # borrada de la base, no solo del navegador
    assert client.get("/auth/me").json()["authenticated"] is False

    # Aunque alguien haya copiado la cookie, ya no sirve.
    other = TestClient(app)
    other.cookies.set("session", token)
    assert other.get("/auth/me").json()["authenticated"] is False


@pytest.mark.parametrize("origin", ["https://sitio-malicioso.com", None])
def test_logout_from_another_origin_is_rejected(client, fake_github, origin):
    start_login(client)
    finish_login(client)
    token = client.cookies["session"]
    assert logout(client, origin=origin).status_code == 403
    assert get_session_user(token) is not None  # la sesión sigue abierta


def test_logout_as_guest_is_harmless(client):
    assert logout(client).status_code == 204


# --- Emisor (iss) en el callback, RFC 9207 (paso 5.7.2) ---


def finish_login_with_iss(client: TestClient, iss: str):
    params = {"code": "code-valido", "state": client.cookies["oauth_state"], "iss": iss}
    return client.get("/auth/github/callback", params=params, follow_redirects=False)


def test_callback_from_github_issuer_is_accepted(client, fake_github):
    start_login(client)
    response = finish_login_with_iss(client, "https://github.com/login/oauth")
    assert response.headers["location"] == f"{settings.app_url}/doc/abc"
    assert "exchange" in fake_github


@pytest.mark.parametrize(
    "iss", ["https://evil.example/login/oauth", "https://github.com/login/oauth/", ""]
)
def test_callback_from_another_issuer_is_rejected(client, fake_github, iss):
    start_login(client)
    response = finish_login_with_iss(client, iss)
    assert response.headers["location"] == f"{settings.app_url}/?login=error"
    # Ni siquiera se canjea el code: se corta antes de hablar con GitHub.
    assert "exchange" not in fake_github
