from __future__ import annotations

from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.db import create_db_engine, init_db
from backend.main import create_app


def pytest_configure(config: pytest.Config) -> None:
    """Ensure the parent directory of a nested --basetemp exists on fresh checkouts."""
    basetemp = config.option.basetemp
    if basetemp:
        Path(basetemp).parent.mkdir(parents=True, exist_ok=True)


@pytest.fixture()
def temp_db_url(tmp_path: Path) -> str:
    db_file = tmp_path / "test_accountable.db"
    return f"sqlite:///{db_file.as_posix()}"


@pytest.fixture()
def client(temp_db_url: str) -> Generator[TestClient, None, None]:
    """FastAPI TestClient backed by an empty isolated SQLite database."""
    engine = create_db_engine(temp_db_url)
    init_db(engine)
    app = create_app(engine=engine, seed_on_startup=False)
    with TestClient(app) as test_client:
        yield test_client
    engine.dispose()


@pytest.fixture()
def seeded_client(temp_db_url: str) -> Generator[TestClient, None, None]:
    """FastAPI TestClient backed by an isolated SQLite database seeded on startup."""
    engine = create_db_engine(temp_db_url)
    app = create_app(engine=engine, seed_on_startup=True)
    with TestClient(app) as test_client:
        yield test_client
    engine.dispose()
