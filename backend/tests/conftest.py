from __future__ import annotations

import os
from collections.abc import Callable, Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.auth import issue_test_token
from backend.db import create_db_engine, run_migrations
from backend.main import create_app

DEFAULT_TEST_EMAIL = "alex.chen@example.com"
DEFAULT_TEST_DISPLAY_NAME = "Alex Chen"


def pytest_configure(config: pytest.Config) -> None:
    """Force isolated offline test auth and ensure --basetemp parent exists."""
    os.environ["ACCOUNTABLE_TEST_AUTH"] = "1"
    os.environ["ACCOUNTABLE_IGNORE_DOTENV"] = "1"
    for key in ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY"):
        os.environ.pop(key, None)

    basetemp = config.option.basetemp
    if basetemp:
        Path(basetemp).parent.mkdir(parents=True, exist_ok=True)


@pytest.fixture()
def auth_headers_for() -> Callable[[str, str | None], dict[str, str]]:
    def _build(email: str, display_name: str | None = None) -> dict[str, str]:
        token = issue_test_token(email, display_name)
        return {"Authorization": f"Bearer {token}"}

    return _build


@pytest.fixture()
def temp_db_url(tmp_path: Path) -> str:
    db_file = tmp_path / "test_accountable.db"
    return f"sqlite:///{db_file.as_posix()}"


@pytest.fixture()
def client(
    temp_db_url: str,
    tmp_path: Path,
    auth_headers_for: Callable[[str, str | None], dict[str, str]],
) -> Generator[TestClient, None, None]:
    """Authenticated FastAPI TestClient backed by an empty isolated SQLite DB."""
    engine = create_db_engine(temp_db_url)
    run_migrations(engine)
    app = create_app(
        engine=engine, seed_on_startup=False, dist_dir=tmp_path / "missing-dist"
    )
    headers = auth_headers_for(DEFAULT_TEST_EMAIL, DEFAULT_TEST_DISPLAY_NAME)
    with TestClient(app, headers=headers) as test_client:
        yield test_client
    engine.dispose()


@pytest.fixture()
def unauthenticated_client(
    temp_db_url: str, tmp_path: Path
) -> Generator[TestClient, None, None]:
    """Unauthenticated FastAPI TestClient backed by an isolated SQLite DB."""
    engine = create_db_engine(temp_db_url)
    run_migrations(engine)
    app = create_app(
        engine=engine, seed_on_startup=False, dist_dir=tmp_path / "missing-dist"
    )
    with TestClient(app) as test_client:
        yield test_client
    engine.dispose()


@pytest.fixture()
def seeded_client(
    temp_db_url: str,
    tmp_path: Path,
    auth_headers_for: Callable[[str, str | None], dict[str, str]],
) -> Generator[TestClient, None, None]:
    """Authenticated FastAPI TestClient backed by a seeded isolated SQLite DB."""
    engine = create_db_engine(temp_db_url)
    app = create_app(
        engine=engine, seed_on_startup=True, dist_dir=tmp_path / "missing-dist"
    )
    headers = auth_headers_for(DEFAULT_TEST_EMAIL, DEFAULT_TEST_DISPLAY_NAME)
    with TestClient(app, headers=headers) as test_client:
        yield test_client
    engine.dispose()
