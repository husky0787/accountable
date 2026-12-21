from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DOTENV_PATH = PROJECT_ROOT / ".env"


def _is_truthy(value: str | None) -> bool:
    return (value or "").strip().lower() in {"1", "true", "yes", "on"}


def is_test_auth_enabled() -> bool:
    return _is_truthy(os.environ.get("ACCOUNTABLE_TEST_AUTH"))


def should_ignore_dotenv() -> bool:
    return (
        _is_truthy(os.environ.get("ACCOUNTABLE_IGNORE_DOTENV"))
        or is_test_auth_enabled()
    )


def load_env_if_allowed(dotenv_path: Path | None = None) -> bool:
    """Load the project .env file unless running in isolated test mode."""
    if should_ignore_dotenv():
        return False
    target = dotenv_path or DOTENV_PATH
    if not target.is_file():
        return False
    return bool(load_dotenv(dotenv_path=target, override=False))


@dataclass(frozen=True)
class Settings:
    database_url: str | None
    supabase_url: str | None
    supabase_publishable_key: str | None
    test_auth_enabled: bool


def get_settings(*, load_dotenv_file: bool = True) -> Settings:
    if load_dotenv_file:
        load_env_if_allowed()
    raw_supabase_url = (os.environ.get("SUPABASE_URL") or "").strip().rstrip("/")
    raw_publishable = (os.environ.get("SUPABASE_PUBLISHABLE_KEY") or "").strip()
    raw_db_url = (os.environ.get("DATABASE_URL") or "").strip()
    return Settings(
        database_url=raw_db_url or None,
        supabase_url=raw_supabase_url or None,
        supabase_publishable_key=raw_publishable or None,
        test_auth_enabled=is_test_auth_enabled(),
    )
