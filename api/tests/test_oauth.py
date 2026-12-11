"""Pruebas de las funciones puras del login con GitHub (paso 5.4.4)."""

from urllib.parse import parse_qs, urlparse

import pytest

from oauth import (
    GitHubError,
    build_authorize_url,
    code_challenge_for,
    generate_code_verifier,
    generate_state,
    is_expected_issuer,
    parse_github_profile,
    safe_next_path,
)


def test_pkce_matches_the_rfc_7636_example():
    # Ejemplo oficial del apéndice B de la RFC 7636 (la norma de PKCE).
    verifier = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"
    assert code_challenge_for(verifier) == "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"


def test_verifier_length_is_within_the_standard():
    for _ in range(100):
        assert 43 <= len(generate_code_verifier()) <= 128


def test_states_are_random():
    assert len({generate_state() for _ in range(1000)}) == 1000


def test_authorize_url_asks_for_pkce_and_no_scopes():
    url = urlparse(build_authorize_url("mi-client-id", "http://localhost:3000/cb", "st", "ch"))
    query = parse_qs(url.query)
    assert (url.scheme, url.netloc, url.path) == ("https", "github.com", "/login/oauth/authorize")
    assert query["client_id"] == ["mi-client-id"]
    assert query["redirect_uri"] == ["http://localhost:3000/cb"]
    assert query["state"] == ["st"]
    assert query["code_challenge"] == ["ch"]
    assert query["code_challenge_method"] == ["S256"]
    assert "scope" not in query  # mínimo privilegio: solo el perfil público


@pytest.mark.parametrize(
    "value",
    ["/", "/doc/1b4e28ba-2fa1-11d2-883f-0016d3cca427", "/doc/abc?x=1"],
)
def test_safe_next_path_keeps_our_own_paths(value):
    assert safe_next_path(value) == value


@pytest.mark.parametrize(
    "value",
    [
        None,
        "",
        "https://otro-sitio.com",
        "//otro-sitio.com",
        "/\\otro-sitio.com",
        "javascript:alert(1)",
        "doc/sin-barra",
        "/doc/\r\nSet-Cookie: x=1",
        "/" + "a" * 300,
    ],
)
def test_safe_next_path_blocks_open_redirects(value):
    assert safe_next_path(value) == "/"


def test_parse_profile_accepts_a_normal_profile():
    profile = parse_github_profile(
        {
            "id": 123,
            "login": "octo-cat",
            "name": "Octo Cat",
            "avatar_url": "https://avatars.githubusercontent.com/u/123",
            "otro_campo": "se ignora",
        }
    )
    assert profile.github_id == 123
    assert profile.login == "octo-cat"
    assert profile.name == "Octo Cat"


def test_parse_profile_drops_optional_fields_that_look_wrong():
    profile = parse_github_profile(
        {"id": 1, "login": "octo", "name": "   ", "avatar_url": "javascript:alert(1)"}
    )
    assert profile.name is None
    assert profile.avatar_url is None


@pytest.mark.parametrize(
    "data",
    [
        None,
        [],
        {"login": "octo"},  # sin id
        {"id": True, "login": "octo"},  # True no es un id
        {"id": -5, "login": "octo"},
        {"id": "123", "login": "octo"},
        {"id": 1},  # sin login
        {"id": 1, "login": "<script>"},
        {"id": 1, "login": "a" * 40},
    ],
)
def test_parse_profile_rejects_invalid_data(data):
    with pytest.raises(GitHubError):
        parse_github_profile(data)


def test_issuer_must_be_github_when_present():
    assert is_expected_issuer(None)  # GitHub no lo hace obligatorio
    assert is_expected_issuer("https://github.com/login/oauth")
    for bad in [
        "https://evil.example/login/oauth",
        "https://github.com/login/oauth/",
        "",
        "github",
    ]:
        assert not is_expected_issuer(bad), bad
