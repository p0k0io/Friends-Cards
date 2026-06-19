from __future__ import annotations

from datetime import datetime, timedelta, timezone
import logging
from pathlib import Path
import sys
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Header, HTTPException, status
from pydantic import BaseModel, Field

import psycopg
from psycopg import errors as pg_errors

try:
    from .config import get_auth_settings
    from .db import execute, fetch_one, get_connection
    from .security import create_session_token, hash_password, hash_session_token, verify_password
except ImportError:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from app.config import get_auth_settings
    from app.db import execute, fetch_one, get_connection
    from app.security import create_session_token, hash_password, hash_session_token, verify_password


logger = logging.getLogger("friends_cards.auth")


router = APIRouter(prefix="/auth", tags=["auth"])


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=32)
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    identifier: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=8, max_length=128)


class AuthUser(BaseModel):
    id: UUID
    username: str
    email: str | None = None
    avatar_url: str | None = None
    status: str
    is_guest: bool
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_at: datetime
    user: AuthUser


class SessionResponse(BaseModel):
    active: bool
    expires_at: datetime | None = None
    user: AuthUser | None = None


def _clean_email(email: str | None) -> str | None:
    if email is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email is required")

    normalized = email.strip().lower()
    if not normalized:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email is required")

    return normalized


def _clean_username(username: str) -> str:
    normalized = username.strip()
    if not normalized:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Username is required")

    return normalized


def _default_avatar_url(username: str) -> str:
    return f"/avatars/{username.lower()}.svg"


def _make_session(user_row: dict[str, object]) -> tuple[AuthResponse, str, datetime]:
    auth_settings = get_auth_settings()
    token = create_session_token()
    token_hash = hash_session_token(token)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=auth_settings.session_ttl_hours)

    return (
        AuthResponse(
        access_token=token,
        expires_at=expires_at,
        user=AuthUser.model_validate(user_row),
        ),
        token_hash,
        expires_at,
    )


def _store_session(connection, user_id: object, token_hash: str, expires_at: datetime) -> None:
    with connection.cursor() as cursor:
        cursor.execute(
            """
            INSERT INTO auth_sessions (user_id, session_token_hash, expires_at)
            VALUES (%s, %s, %s)
            """,
            (user_id, token_hash, expires_at),
        )
        cursor.execute(
            """
            UPDATE users
            SET status = 'online'
            WHERE id = %s
            """,
            (user_id,),
        )


def _load_user_by_token(token: str) -> dict[str, object] | None:
    token_hash = hash_session_token(token)
    session_row = fetch_one(
        """
        SELECT
            u.id,
            u.username,
            u.email,
            u.avatar_url,
            u.status,
            u.is_guest,
            u.created_at,
            s.expires_at
        FROM auth_sessions s
        INNER JOIN users u ON u.id = s.user_id
        WHERE s.session_token_hash = %s
          AND s.revoked_at IS NULL
          AND s.expires_at > NOW()
        LIMIT 1
        """,
        (token_hash,),
    )

    if session_row is None:
        return None

    execute(
        """
        UPDATE auth_sessions
        SET last_seen_at = NOW()
        WHERE session_token_hash = %s
        """,
        (token_hash,),
    )
    execute(
        """
        UPDATE users
        SET status = 'online'
        WHERE id = %s
        """,
        (session_row["id"],),
    )
    return session_row


def _get_bearer_token(authorization: str | None) -> str:
    if authorization is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Missing authorization token")

    scheme, _, token = authorization.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid authorization header")

    return token.strip()


@router.post("/register", response_model=AuthResponse)
def register(request: RegisterRequest) -> AuthResponse:
    username = _clean_username(request.username)
    email = _clean_email(request.email)
    logger.info("register attempt username=%s email=%s", username, email)

    existing_user = fetch_one(
        """
        SELECT id
        FROM users
          WHERE lower(username) = lower(%s::text)
              OR lower(email) = lower(%s::text)
        LIMIT 1
        """,
          (username, email),
    )
    if existing_user is not None:
        logger.warning("register rejected duplicate username=%s email=%s", username, email)
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username or email already exists")

    password_hash = hash_password(request.password)
    try:
        with get_connection() as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    """
                    INSERT INTO users (username, email, password_hash, is_guest, avatar_url, status)
                    VALUES (%s, %s, %s, FALSE, %s, 'online')
                    RETURNING id, username, email, avatar_url, status, is_guest, created_at
                    """,
                    (username, email, password_hash, _default_avatar_url(username)),
                )
                user_row = cursor.fetchone()

                if user_row is None:
                    raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail="Unable to create user")

                response, token_hash, expires_at = _make_session(user_row)
                _store_session(connection, user_row["id"], token_hash, expires_at)

            connection.commit()
    except HTTPException:
        raise
    except pg_errors.UniqueViolation as exc:
        logger.exception("register unique violation username=%s email=%s", username, email)
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Register conflict: {exc}") from exc
    except pg_errors.NotNullViolation as exc:
        logger.exception("register not-null violation username=%s email=%s", username, email)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Register data missing: {exc}") from exc
    except Exception as exc:
        logger.exception("register failed username=%s email=%s", username, email)
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Register failed: {type(exc).__name__}: {exc}") from exc

    logger.info("register success username=%s user_id=%s", username, response.user.id)

    return response


@router.post("/login", response_model=AuthResponse)
def login(request: LoginRequest) -> AuthResponse:
    identifier = request.identifier.strip()
    logger.info("login attempt identifier=%s", identifier)
    user_row = fetch_one(
        """
        SELECT id, username, email, avatar_url, status, is_guest, created_at, password_hash
        FROM users
          WHERE lower(username) = lower(%s::text)
              OR lower(email) = lower(%s::text)
        LIMIT 1
        """,
        (identifier, identifier),
    )

    if user_row is None or not user_row.get("password_hash"):
        logger.warning("login rejected identifier=%s reason=not_found_or_guest", identifier)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    if not verify_password(request.password, str(user_row["password_hash"])):
        logger.warning("login rejected identifier=%s reason=bad_password", identifier)
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    user_row.pop("password_hash", None)
    response, token_hash, expires_at = _make_session(user_row)

    try:
        with get_connection() as connection:
            _store_session(connection, user_row["id"], token_hash, expires_at)
            connection.commit()
    except pg_errors.UniqueViolation as exc:
        logger.exception("login unique violation identifier=%s", identifier)
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Login conflict: {exc}") from exc
    except pg_errors.NotNullViolation as exc:
        logger.exception("login not-null violation identifier=%s", identifier)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Login data missing: {exc}") from exc
    except Exception as exc:
        logger.exception("login failed to store session identifier=%s user_id=%s", identifier, user_row["id"])
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=f"Login failed: {type(exc).__name__}: {exc}") from exc

    logger.info("login success identifier=%s user_id=%s", identifier, user_row["id"])

    return response


@router.get("/session", response_model=SessionResponse)
def session_status(authorization: Annotated[str | None, Header()] = None) -> SessionResponse:
    token = _get_bearer_token(authorization)
    user_row = _load_user_by_token(token)

    if user_row is None:
        logger.warning("session check rejected reason=expired_or_invalid")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired or invalid")

    logger.info("session check success user_id=%s", user_row["id"])
    return SessionResponse(active=True, expires_at=user_row["expires_at"], user=AuthUser.model_validate(user_row))


@router.post("/logout", response_model=dict[str, bool])
def logout(authorization: Annotated[str | None, Header()] = None) -> dict[str, bool]:
    token = _get_bearer_token(authorization)
    token_hash = hash_session_token(token)
    logger.info("logout attempt token_hash_prefix=%s", token_hash[:8])
    session_row = fetch_one(
        """
        SELECT user_id
        FROM auth_sessions
        WHERE session_token_hash = %s
          AND revoked_at IS NULL
        LIMIT 1
        """,
        (token_hash,),
    )

    if session_row is None:
        logger.warning("logout rejected reason=session_not_found")
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Session expired or invalid")

    execute(
        """
        UPDATE auth_sessions
        SET revoked_at = NOW()
        WHERE session_token_hash = %s
        """,
        (token_hash,),
    )
    execute(
        """
        UPDATE users
        SET status = 'offline'
        WHERE id = %s
        """,
        (session_row["user_id"],),
    )
    logger.info("logout success user_id=%s", session_row["user_id"])
    return {"ok": True}