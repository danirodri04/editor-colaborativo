"""Pruebas de usuarios y sesiones (paso 5.4.2)."""

import string
from datetime import timedelta

from database import get_connection
from sessions import (
    MAX_TOKEN_LENGTH,
    SESSION_DURATION,
    create_session,
    delete_expired_sessions,
    delete_session,
    generate_session_token,
    get_session_user,
    hash_token,
)
from users import upsert_github_user

URL_SAFE_CHARS = set(string.ascii_letters + string.digits + "-_")


def count_sessions(token_hash: str) -> int:
    with get_connection() as conn:
        return conn.execute(
            "SELECT count(*) FROM sessions WHERE token_hash = %s", (token_hash,)
        ).fetchone()[0]


# --- Funciones puras (sin base de datos) ---


def test_tokens_are_long_random_and_url_safe():
    tokens = {generate_session_token() for _ in range(1000)}
    assert len(tokens) == 1000  # ninguno repetido
    for token in tokens:
        assert len(token) == 43
        assert set(token) <= URL_SAFE_CHARS  # se puede poner en una cookie sin escapar nada


def test_hash_is_deterministic_and_hides_the_token():
    token = generate_session_token()
    assert hash_token(token) == hash_token(token)
    assert hash_token(token) != token
    assert len(hash_token(token)) == 64  # SHA-256 en hexadecimal


# --- Usuarios ---


def test_upsert_creates_then_updates_the_same_user(test_user):
    updated = upsert_github_user(
        test_user.github_id, "nuevo-login", "Otro Nombre", "https://x/a.png"
    )
    assert updated.id == test_user.id  # misma fila: se busca por github_id, no por login
    assert updated.login == "nuevo-login"
    assert updated.name == "Otro Nombre"


# --- Sesiones ---


def test_valid_session_returns_its_user(test_user):
    token = create_session(test_user.id)
    assert get_session_user(token) == test_user


def test_database_stores_only_the_hash(test_user):
    token = create_session(test_user.id)
    assert count_sessions(token) == 0
    assert count_sessions(hash_token(token)) == 1


def test_session_lasts_seven_days(test_user):
    token = create_session(test_user.id)
    with get_connection() as conn:
        duration = conn.execute(
            "SELECT expires_at - created_at FROM sessions WHERE token_hash = %s",
            (hash_token(token),),
        ).fetchone()[0]
    assert abs(duration - SESSION_DURATION) < timedelta(seconds=5)


def test_tampered_token_is_rejected(test_user):
    token = create_session(test_user.id)
    last = "A" if token[-1] != "A" else "B"
    assert get_session_user(token[:-1] + last) is None


def test_missing_or_garbage_tokens_are_rejected():
    assert get_session_user(None) is None
    assert get_session_user("") is None
    assert get_session_user("x" * (MAX_TOKEN_LENGTH + 1)) is None
    assert get_session_user("no-existe") is None


def test_expired_session_is_rejected_and_cleaned_up(test_user):
    token = create_session(test_user.id)
    with get_connection() as conn:
        conn.execute(
            "UPDATE sessions SET expires_at = now() - interval '1 second' WHERE token_hash = %s",
            (hash_token(token),),
        )
    assert get_session_user(token) is None
    assert delete_expired_sessions() >= 1
    assert count_sessions(hash_token(token)) == 0


def test_logout_invalidates_the_token(test_user):
    token = create_session(test_user.id)
    other_token = create_session(test_user.id)  # otra sesión (otro navegador)
    delete_session(token)
    assert get_session_user(token) is None
    assert get_session_user(other_token) == test_user  # solo se cierra esa sesión


def test_deleting_a_user_deletes_their_sessions(test_user):
    token = create_session(test_user.id)
    with get_connection() as conn:
        conn.execute("DELETE FROM users WHERE id = %s", (test_user.id,))
    assert count_sessions(hash_token(token)) == 0
