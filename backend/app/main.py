import logging
import os
import time
from pathlib import Path
import sys
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.responses import Response
from app.api.games import router as games_router
from app.api.room import router as room_router

try:
    from .auth import router as auth_router
    from .db.db import check_database_connection
    from .db.db import execute
except ImportError:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from app.auth import router as auth_router
    from backend.app.db.db import check_database_connection
    from backend.app.db.db import execute


logging.basicConfig(
    level=getattr(logging, os.getenv("LOG_LEVEL", "INFO").upper(), logging.INFO),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)

logger = logging.getLogger("friends_cards.api")

app = FastAPI(title="Friends & Cards API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Request-ID"],
)

app.include_router(auth_router, prefix="/api")
app.include_router(games_router, prefix="/api")
app.include_router(room_router, prefix="/api")


@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    request_id = str(uuid4())
    started_at = time.perf_counter()
    logger.info("request start id=%s method=%s path=%s", request_id, request.method, request.url.path)

    try:
        response = await call_next(request)
    except Exception:
        logger.exception("request failed id=%s method=%s path=%s", request_id, request.method, request.url.path)
        raise

    elapsed_ms = (time.perf_counter() - started_at) * 1000
    response.headers["X-Request-ID"] = request_id
    logger.info(
        "request done id=%s method=%s path=%s status=%s duration_ms=%.2f",
        request_id,
        request.method,
        request.url.path,
        getattr(response, "status_code", "unknown"),
        elapsed_ms,
    )
    return response


@app.on_event("startup")
def ensure_auth_schema() -> None:
    logger.info("bootstrapping auth schema")
    try:
        execute('CREATE EXTENSION IF NOT EXISTS "pgcrypto"')
        execute(
            """
            CREATE TABLE IF NOT EXISTS auth_sessions (
                id                  UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id             UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                session_token_hash   TEXT       NOT NULL UNIQUE,
                expires_at          TIMESTAMPTZ NOT NULL,
                revoked_at          TIMESTAMPTZ,
                last_seen_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
            """
        )
        execute("CREATE INDEX IF NOT EXISTS idx_auth_sessions_user_id ON auth_sessions (user_id)")
        execute("CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires_at ON auth_sessions (expires_at)")
        execute("CREATE INDEX IF NOT EXISTS idx_auth_sessions_active ON auth_sessions (revoked_at, expires_at)")
    except Exception:
        logger.exception("auth schema bootstrap failed")
        raise
    logger.info("auth schema ready")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/api/db-health")
def database_health() -> dict[str, object]:
    try:
        result = check_database_connection()
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database connection failed: {exc}") from exc

    return {"status": "ok", **result}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=False)
