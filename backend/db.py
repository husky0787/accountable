from __future__ import annotations

import os
import threading
from collections.abc import Generator
from contextlib import contextmanager
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from alembic import command
from alembic.config import Config as AlembicConfig
from sqlalchemy import (
    Boolean,
    Column,
    ColumnElement,
    Connection,
    CursorResult,
    Date,
    DateTime,
    Engine,
    Float,
    ForeignKey,
    Inspector,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    event,
    func,
    inspect,
    select,
)

from backend.config import PROJECT_ROOT, load_env_if_allowed

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "accountable.db"
MIGRATIONS_DIR = Path(__file__).resolve().parent / "migrations"
SAMPLE_DATA_ACTOR = "Sample data"
CORE_TABLES = ("organizations", "contacts", "deals", "activities")
ATTRIBUTION_COLUMNS = ("created_by", "updated_by")
SEED_LOCK_KEY = 4815162342
PIPELINE_LOCK_KEY = 4815162343

_LOCAL_LOCKS: dict[int, threading.Lock] = {}
_LOCAL_LOCKS_GUARD = threading.Lock()

metadata = MetaData()

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String(200), nullable=False),
    Column("website", String(500), nullable=True),
    Column("industry", String(120), nullable=True),
    Column("notes", Text, nullable=True),
    Column("created_by", String(255), nullable=False, default=SAMPLE_DATA_ACTOR),
    Column("updated_by", String(255), nullable=False, default=SAMPLE_DATA_ACTOR),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String(200), nullable=False),
    Column("email", String(255), nullable=True),
    Column("phone", String(50), nullable=True),
    Column("job_title", String(150), nullable=True),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="SET NULL"),
        nullable=True,
    ),
    Column("status", String(20), nullable=False, default="lead"),
    Column("created_by", String(255), nullable=False, default=SAMPLE_DATA_ACTOR),
    Column("updated_by", String(255), nullable=False, default=SAMPLE_DATA_ACTOR),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
)

deals = Table(
    "deals",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String(250), nullable=False),
    Column(
        "organization_id",
        Integer,
        ForeignKey("organizations.id", ondelete="SET NULL"),
        nullable=True,
    ),
    Column(
        "contact_id",
        Integer,
        ForeignKey("contacts.id", ondelete="SET NULL"),
        nullable=True,
    ),
    Column("stage", String(30), nullable=False, default="New"),
    Column("value", Float, nullable=False, default=0.0),
    Column("probability", Integer, nullable=False, default=10),
    Column("close_date", Date, nullable=True),
    Column("position", Integer, nullable=False, default=0),
    Column("created_by", String(255), nullable=False, default=SAMPLE_DATA_ACTOR),
    Column("updated_by", String(255), nullable=False, default=SAMPLE_DATA_ACTOR),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
)

activities = Table(
    "activities",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("type", String(30), nullable=False),
    Column("description", Text, nullable=False),
    Column("occurred_at", DateTime, nullable=False),
    Column(
        "contact_id",
        Integer,
        ForeignKey("contacts.id", ondelete="SET NULL"),
        nullable=True,
    ),
    Column(
        "deal_id",
        Integer,
        ForeignKey("deals.id", ondelete="SET NULL"),
        nullable=True,
    ),
    Column("follow_up_date", Date, nullable=True),
    Column("follow_up_done", Boolean, nullable=False, default=False),
    Column("created_by", String(255), nullable=False, default=SAMPLE_DATA_ACTOR),
    Column("updated_by", String(255), nullable=False, default=SAMPLE_DATA_ACTOR),
    Column("created_at", DateTime, nullable=False),
    Column("updated_at", DateTime, nullable=False),
)


def utcnow() -> datetime:
    """Return naive UTC datetime for consistent SQLAlchemy Core storage."""
    return datetime.now(UTC).replace(tzinfo=None)


def inserted_id(result: CursorResult[Any]) -> int:
    """Extract the integer primary key from a SQLAlchemy insert result."""
    pk = result.inserted_primary_key
    assert pk is not None
    return int(pk[0])


def normalize_database_url(url: str) -> str:
    """Ensure Postgres URLs use the psycopg v3 SQLAlchemy driver."""
    trimmed = url.strip()
    if trimmed.startswith("postgres://"):
        return "postgresql+psycopg://" + trimmed.removeprefix("postgres://")
    if trimmed.startswith("postgresql://"):
        return "postgresql+psycopg://" + trimmed.removeprefix("postgresql://")
    return trimmed


def get_database_url(db_url: str | None = None) -> str:
    if db_url:
        return normalize_database_url(db_url)
    env_path = os.environ.get("ACCOUNTABLE_DB_PATH")
    if env_path:
        db_path = Path(env_path).expanduser().resolve()
        db_path.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{db_path.as_posix()}"
    load_env_if_allowed()
    env_url = (os.environ.get("DATABASE_URL") or "").strip()
    if env_url:
        return normalize_database_url(env_url)
    DEFAULT_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    return f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"


def _unicode_lower(value: str | None) -> str | None:
    if value is None:
        return None
    return str(value).lower()


def _configure_sqlite_connection(
    dbapi_connection: Any, _connection_record: Any
) -> None:
    cursor = dbapi_connection.cursor()
    try:
        cursor.execute("PRAGMA foreign_keys=ON")
    finally:
        cursor.close()
    # SQLite's built-in LOWER() only folds ASCII; register Python's Unicode lower()
    # so case-insensitive search and sorting match Postgres behavior.
    dbapi_connection.create_function("lower", 1, _unicode_lower)


def create_db_engine(db_url: str | None = None) -> Engine:
    url = get_database_url(db_url)
    if url.startswith("sqlite"):
        engine = create_engine(
            url, connect_args={"check_same_thread": False}, future=True
        )
        event.listen(engine, "connect", _configure_sqlite_connection)
        return engine
    # Disable psycopg automatic prepared statements for Supabase Transaction Pooler.
    return create_engine(
        url,
        pool_pre_ping=True,
        connect_args={"prepare_threshold": None},
        future=True,
    )


def _get_local_lock(lock_key: int) -> threading.Lock:
    with _LOCAL_LOCKS_GUARD:
        lock = _LOCAL_LOCKS.get(lock_key)
        if lock is None:
            lock = threading.Lock()
            _LOCAL_LOCKS[lock_key] = lock
        return lock


@contextmanager
def serialized_write_transaction(
    engine: Engine, lock_key: int
) -> Generator[Connection]:
    """Serialize write transactions across Postgres processes or SQLite threads."""
    if engine.dialect.name == "postgresql":
        with engine.begin() as conn:
            conn.execute(select(func.pg_advisory_xact_lock(lock_key)))
            yield conn
        return
    with _get_local_lock(lock_key), engine.begin() as conn:
        yield conn


def escape_like_pattern(term: str) -> str:
    return term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _normalize_search_term(term: str) -> str:
    return term.lower().replace("\u03c2", "\u03c3")


def _normalized_search_expr(column: ColumnElement[Any]) -> ColumnElement[Any]:
    return func.replace(func.lower(column), "\u03c2", "\u03c3")


def case_insensitive_contains(
    column: ColumnElement[Any], term: str
) -> ColumnElement[bool]:
    escaped = escape_like_pattern(_normalize_search_term(term))
    return _normalized_search_expr(column).like(f"%{escaped}%", escape="\\")


def case_insensitive_sort_key(column: ColumnElement[Any]) -> ColumnElement[Any]:
    return _normalized_search_expr(column)


def _build_alembic_config() -> AlembicConfig:
    cfg = AlembicConfig(str(PROJECT_ROOT / "alembic.ini"))
    cfg.set_main_option("script_location", str(MIGRATIONS_DIR))
    return cfg


def _resolve_unversioned_stamp(
    inspector: Inspector, table_names: set[str]
) -> str | None:
    if "alembic_version" in table_names:
        return None
    present_core = [table for table in CORE_TABLES if table in table_names]
    if not present_core:
        return None
    missing_core = [table for table in CORE_TABLES if table not in table_names]
    if missing_core:
        raise RuntimeError(
            "Unversioned database is missing core tables: " + ", ".join(missing_core)
        )

    present_attr: list[str] = []
    missing_attr: list[str] = []
    for table in CORE_TABLES:
        cols = {col["name"] for col in inspector.get_columns(table)}
        for attr_col in ATTRIBUTION_COLUMNS:
            label = f"{table}.{attr_col}"
            if attr_col in cols:
                present_attr.append(label)
            else:
                missing_attr.append(label)

    if not missing_attr:
        return "0002_add_attribution_columns"
    if not present_attr:
        return "0001_initial_schema"
    raise RuntimeError(
        "Unversioned database has partially applied attribution columns; missing: "
        + ", ".join(missing_attr)
    )


def run_migrations(engine: Engine, target: str = "head") -> None:
    """Apply Alembic migrations to the target revision on the given engine."""
    cfg = _build_alembic_config()
    with engine.begin() as conn:
        cfg.attributes["connection"] = conn
        inspector = inspect(conn)
        table_names = set(inspector.get_table_names())
        stamp_rev = _resolve_unversioned_stamp(inspector, table_names)
        if stamp_rev is not None:
            command.stamp(cfg, stamp_rev)
        command.upgrade(cfg, target)


def init_db(engine: Engine) -> None:
    run_migrations(engine)
