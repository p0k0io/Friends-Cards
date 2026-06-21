from backend.app.core.security import create_session_token, hash_password, hash_session_token, verify_password


def test_password_hash_roundtrip():
    hashed = hash_password("Secret123!")

    assert hashed != "Secret123!"
    assert verify_password("Secret123!", hashed) is True
    assert verify_password("wrong-password", hashed) is False


def test_session_token_hash_is_deterministic_for_same_token():
    token = create_session_token()

    assert hash_session_token(token) == hash_session_token(token)
    assert hash_session_token(token) != token