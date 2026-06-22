from contextlib import contextmanager
from typing import Any, Iterator
from pathlib import Path
import sys

import psycopg
from psycopg.rows import dict_row

try:
    from app.core.config import get_database_settings
except ImportError:
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    from app.core.config import get_database_settings


@contextmanager
def get_connection() -> Iterator[psycopg.Connection[Any]]:
    settings = get_database_settings()
    with psycopg.connect(
        host=settings.host,
        port=settings.port,
        dbname=settings.name,
        user=settings.user,
        password=settings.password,
        row_factory=dict_row,
    ) as connection:
        yield connection


def fetch_one(query: str, params: tuple[Any, ...] = ()) -> dict[str, Any] | None:
    with get_connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(query, params)
            return cursor.fetchone()


def execute(query: str, params: tuple[Any, ...] = ()) -> None:
    with get_connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(query, params)
        connection.commit()


def check_database_connection() -> dict[str, Any]:
    settings = get_database_settings()
    with psycopg.connect(
        host=settings.host,
        port=settings.port,
        dbname=settings.name,
        user=settings.user,
        password=settings.password,
    ) as connection:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            row = cursor.fetchone()

    if row is None:
        raise RuntimeError("The database did not return a response")

    return {
        "connected": True,
        "database": settings.name,
        "host": settings.host,
        "port": settings.port,
    }

def fetch_all(
    query: str,
    params: tuple[Any, ...] = (),
) -> list[dict[str, Any]]:
    with get_connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(query, params)
            return list(cursor.fetchall())
        
def insert_and_return_id(query: str, params: tuple[Any, ...] = ()) -> dict:
    with get_connection() as connection:
        with connection.cursor() as cursor:
            cursor.execute(query, params)
            row = cursor.fetchone()
        connection.commit()
    return row