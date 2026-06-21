from backend.app.db import db


def test_check_database_connection_uses_expected_settings(monkeypatch):
    captured = {}

    class FakeCursor:
        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def execute(self, query: str) -> None:
            captured["query"] = query

        def fetchone(self):
            return (1,)

    class FakeConnection:
        def __enter__(self):
            return self

        def __exit__(self, exc_type, exc, tb):
            return False

        def cursor(self):
            return FakeCursor()

    def fake_connect(**kwargs):
        captured.update(kwargs)
        return FakeConnection()

    monkeypatch.setattr(db.psycopg, "connect", fake_connect)

    result = db.check_database_connection()

    assert result["connected"] is True
    assert result["database"] == "postgres"
    assert result["host"] == "localhost"
    assert result["port"] == 5433
    assert captured["query"] == "SELECT 1"
    assert captured["host"] == "localhost"
    assert captured["port"] == 5433
    assert captured["dbname"] == "postgres"
    assert captured["user"] == "postgres"
    assert captured["password"] == "admin"
