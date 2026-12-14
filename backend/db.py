from __future__ import annotations

import os
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from sqlalchemy import (
    Boolean,
    Column,
    CursorResult,
    Date,
    DateTime,
    Engine,
    Float,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
)

DEFAULT_DB_PATH = Path(__file__).resolve().parent / "accountable.db"

metadata = MetaData()

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True, autoincrement=True),
    Column("name", String(200), nullable=False),
    Column("website", String(500), nullable=True),
    Column("industry", String(120), nullable=True),
    Column("notes", Text, nullable=True),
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


def get_database_url(db_url: str | None = None) -> str:
    if db_url:
        return db_url
    env_path = os.environ.get("ACCOUNTABLE_DB_PATH")
    if env_path:
        db_path = Path(env_path).expanduser().resolve()
        db_path.parent.mkdir(parents=True, exist_ok=True)
        return f"sqlite:///{db_path.as_posix()}"
    env_url = os.environ.get("DATABASE_URL")
    if env_url:
        return env_url
    DEFAULT_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    return f"sqlite:///{DEFAULT_DB_PATH.as_posix()}"


def create_db_engine(db_url: str | None = None) -> Engine:
    url = get_database_url(db_url)
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    return create_engine(url, connect_args=connect_args, future=True)


def init_db(engine: Engine) -> None:
    metadata.create_all(engine)
