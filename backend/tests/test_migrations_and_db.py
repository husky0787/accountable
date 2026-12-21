from __future__ import annotations

import importlib
import io
from pathlib import Path
from typing import cast

import pytest
from alembic.config import Config
from alembic.operations import Operations
from alembic.runtime.migration import MigrationContext
from pytest import MonkeyPatch
from sqlalchemy import (
    Column,
    DateTime,
    Engine,
    Integer,
    MetaData,
    String,
    Table,
    insert,
    inspect,
    select,
    text,
)

from backend import db as backend_db
from backend.config import get_settings, load_env_if_allowed
from backend.db import (
    SAMPLE_DATA_ACTOR,
    case_insensitive_contains,
    case_insensitive_sort_key,
    create_db_engine,
    get_database_url,
    metadata,
    normalize_database_url,
    organizations,
    run_migrations,
    utcnow,
)


def test_run_migrations_creates_schema_and_is_idempotent(tmp_path: Path) -> None:
    db_file = tmp_path / "fresh.db"
    engine = create_db_engine(f"sqlite:///{db_file.as_posix()}")
    try:
        run_migrations(engine)
        run_migrations(engine)

        inspector = inspect(engine)
        tables = set(inspector.get_table_names())
        assert {
            "organizations",
            "contacts",
            "deals",
            "activities",
            "alembic_version",
        } <= tables
        for table_name in ("organizations", "contacts", "deals", "activities"):
            columns = {col["name"] for col in inspector.get_columns(table_name)}
            assert {"created_by", "updated_by"} <= columns
    finally:
        engine.dispose()


def test_upgrade_from_0001_to_0002_preserves_rows_with_sample_data_actor(
    tmp_path: Path,
) -> None:
    db_file = tmp_path / "upgrade.db"
    engine = create_db_engine(f"sqlite:///{db_file.as_posix()}")
    try:
        run_migrations(engine, target="0001_initial_schema")
        legacy_meta = MetaData()
        legacy_orgs = Table(
            "organizations",
            legacy_meta,
            Column("id", Integer, primary_key=True),
            Column("name", String(200), nullable=False),
            Column("created_at", DateTime, nullable=False),
            Column("updated_at", DateTime, nullable=False),
        )
        now = utcnow()
        with engine.begin() as conn:
            conn.execute(
                insert(legacy_orgs).values(
                    name="Legacy Co", created_at=now, updated_at=now
                )
            )

        run_migrations(engine, target="head")

        with engine.connect() as conn:
            row = conn.execute(select(organizations)).mappings().one()
            assert row["name"] == "Legacy Co"
            assert row["created_by"] == SAMPLE_DATA_ACTOR
            assert row["updated_by"] == SAMPLE_DATA_ACTOR
    finally:
        engine.dispose()


def test_database_url_normalization_and_precedence(
    tmp_path: Path, monkeypatch: MonkeyPatch
) -> None:
    assert (
        normalize_database_url("postgres://user:pass@host:5432/db")
        == "postgresql+psycopg://user:pass@host:5432/db"
    )
    assert (
        normalize_database_url("postgresql://user:pass@host:5432/db")
        == "postgresql+psycopg://user:pass@host:5432/db"
    )
    assert (
        normalize_database_url("postgresql+psycopg://user:pass@host:5432/db")
        == "postgresql+psycopg://user:pass@host:5432/db"
    )

    sqlite_path = tmp_path / "override.db"
    monkeypatch.setenv("ACCOUNTABLE_DB_PATH", str(sqlite_path))
    monkeypatch.setenv("DATABASE_URL", "postgresql://user:pass@host:5432/db")
    assert get_database_url() == f"sqlite:///{sqlite_path.resolve().as_posix()}"

    monkeypatch.delenv("ACCOUNTABLE_DB_PATH")
    assert get_database_url() == "postgresql+psycopg://user:pass@host:5432/db"


def test_config_ignores_dotenv_when_isolated(
    tmp_path: Path, monkeypatch: MonkeyPatch
) -> None:
    fake_env = tmp_path / "sample.env"
    fake_env.write_text(
        "SUPABASE_URL=https://example-project.supabase.co\n"
        "SUPABASE_PUBLISHABLE_KEY=sb_publishable_fake\n",
        encoding="utf-8",
    )
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_PUBLISHABLE_KEY", raising=False)
    monkeypatch.setenv("ACCOUNTABLE_IGNORE_DOTENV", "1")
    monkeypatch.delenv("ACCOUNTABLE_TEST_AUTH", raising=False)

    assert load_env_if_allowed(fake_env) is False
    settings = get_settings(load_dotenv_file=False)
    assert settings.supabase_url is None
    assert settings.supabase_publishable_key is None

    monkeypatch.delenv("ACCOUNTABLE_IGNORE_DOTENV")
    assert load_env_if_allowed(fake_env) is True
    loaded = get_settings(load_dotenv_file=False)
    assert loaded.supabase_url == "https://example-project.supabase.co"
    assert loaded.supabase_publishable_key == "sb_publishable_fake"


def test_case_insensitive_contains_handles_unicode_and_wildcards(
    tmp_path: Path,
) -> None:
    db_file = tmp_path / "search_helpers.db"
    engine = create_db_engine(f"sqlite:///{db_file.as_posix()}")
    try:
        run_migrations(engine)
        now = utcnow()
        names = ["Café Delta", "100% Growth", "alpha_beta", "Plain Corp", "Beta\\One"]
        with engine.begin() as conn:
            for name in names:
                conn.execute(
                    insert(organizations).values(
                        name=name,
                        created_by=SAMPLE_DATA_ACTOR,
                        updated_by=SAMPLE_DATA_ACTOR,
                        created_at=now,
                        updated_at=now,
                    )
                )

        with engine.connect() as conn:
            unicode_hits = (
                conn.execute(
                    select(organizations.c.name).where(
                        case_insensitive_contains(organizations.c.name, "CAFÉ")
                    )
                )
                .scalars()
                .all()
            )
            assert unicode_hits == ["Café Delta"]

            percent_hits = (
                conn.execute(
                    select(organizations.c.name).where(
                        case_insensitive_contains(organizations.c.name, "%")
                    )
                )
                .scalars()
                .all()
            )
            assert percent_hits == ["100% Growth"]

            underscore_hits = (
                conn.execute(
                    select(organizations.c.name).where(
                        case_insensitive_contains(organizations.c.name, "_")
                    )
                )
                .scalars()
                .all()
            )
            assert underscore_hits == ["alpha_beta"]

            backslash_hits = (
                conn.execute(
                    select(organizations.c.name).where(
                        case_insensitive_contains(organizations.c.name, "\\")
                    )
                )
                .scalars()
                .all()
            )
            assert backslash_hits == ["Beta\\One"]

            sorted_names = (
                conn.execute(
                    select(organizations.c.name).order_by(
                        case_insensitive_sort_key(organizations.c.name)
                    )
                )
                .scalars()
                .all()
            )
            assert sorted_names == [
                "100% Growth",
                "alpha_beta",
                "Beta\\One",
                "Café Delta",
                "Plain Corp",
            ]
    finally:
        engine.dispose()


def test_rls_migration_emits_postgres_ddl_only_for_postgresql() -> None:
    rls_migration = importlib.import_module(
        "backend.migrations.versions.0003_enable_rls"
    )

    pg_up = io.StringIO()
    pg_ctx = MigrationContext.configure(
        dialect_name="postgresql",
        opts={"as_sql": True, "output_buffer": pg_up},
    )
    with Operations.context(pg_ctx):
        rls_migration.upgrade()
    up_sql = pg_up.getvalue()
    for table_name in (
        "alembic_version",
        "organizations",
        "contacts",
        "deals",
        "activities",
    ):
        assert (
            f'ALTER TABLE IF EXISTS public."{table_name}" ENABLE ROW LEVEL SECURITY'
            in up_sql
        )

    pg_down = io.StringIO()
    pg_down_ctx = MigrationContext.configure(
        dialect_name="postgresql",
        opts={"as_sql": True, "output_buffer": pg_down},
    )
    with Operations.context(pg_down_ctx):
        rls_migration.downgrade()
    down_sql = pg_down.getvalue()
    for table_name in (
        "alembic_version",
        "organizations",
        "contacts",
        "deals",
        "activities",
    ):
        assert (
            f'ALTER TABLE IF EXISTS public."{table_name}" DISABLE ROW LEVEL SECURITY'
            in down_sql
        )

    sqlite_buf = io.StringIO()
    sqlite_ctx = MigrationContext.configure(
        dialect_name="sqlite",
        opts={"as_sql": True, "output_buffer": sqlite_buf},
    )
    with Operations.context(sqlite_ctx):
        rls_migration.upgrade()
        rls_migration.downgrade()
    assert sqlite_buf.getvalue().strip() == ""


def test_unversioned_db_with_attribution_stamps_0002_and_upgrades_to_0003(
    tmp_path: Path, monkeypatch: MonkeyPatch
) -> None:
    db_file = tmp_path / "unversioned_attributed.db"
    engine = create_db_engine(f"sqlite:///{db_file.as_posix()}")
    stamped_revisions: list[str] = []
    real_stamp = backend_db.command.stamp

    def record_stamp(cfg: Config, revision: str) -> None:
        stamped_revisions.append(revision)
        real_stamp(cfg, revision)

    monkeypatch.setattr(backend_db.command, "stamp", record_stamp)
    try:
        metadata.create_all(engine)
        assert "alembic_version" not in set(inspect(engine).get_table_names())

        run_migrations(engine)

        assert stamped_revisions == ["0002_add_attribution_columns"]
        with engine.connect() as conn:
            versions = (
                conn.execute(text("SELECT version_num FROM alembic_version"))
                .scalars()
                .all()
            )
        assert versions == ["0003_enable_rls"]
    finally:
        engine.dispose()


def test_unversioned_db_with_partial_attribution_raises(tmp_path: Path) -> None:
    db_file = tmp_path / "partial_unversioned.db"
    engine = create_db_engine(f"sqlite:///{db_file.as_posix()}")
    try:
        run_migrations(engine, target="0001_initial_schema")
        with engine.begin() as conn:
            conn.execute(text("DROP TABLE alembic_version"))
            conn.execute(
                text(
                    "ALTER TABLE organizations ADD COLUMN created_by VARCHAR(255) "
                    "NOT NULL DEFAULT 'Sample data'"
                )
            )
        with pytest.raises(RuntimeError, match="partially applied"):
            run_migrations(engine)
    finally:
        engine.dispose()


def test_postgres_engine_disables_prepared_statements(
    monkeypatch: MonkeyPatch,
) -> None:
    captured: dict[str, object] = {}

    def fake_create_engine(url: str, **kwargs: object) -> object:
        captured["url"] = url
        captured["kwargs"] = kwargs
        return object()

    monkeypatch.setattr(backend_db, "create_engine", fake_create_engine)
    create_db_engine(
        "postgresql://user:pass@aws-0-us.pooler.supabase.com:6543/postgres"
    )
    assert captured["url"] == (
        "postgresql+psycopg://user:pass@aws-0-us.pooler.supabase.com:6543/postgres"
    )
    kwargs = captured["kwargs"]
    assert isinstance(kwargs, dict)
    assert kwargs["pool_pre_ping"] is True
    assert kwargs["connect_args"] == {"prepare_threshold": None}


def test_case_insensitive_contains_matches_greek_final_sigma(tmp_path: Path) -> None:
    db_file = tmp_path / "greek_sigma.db"
    engine = create_db_engine(f"sqlite:///{db_file.as_posix()}")
    try:
        run_migrations(engine)
        now = backend_db.utcnow()
        with engine.begin() as conn:
            conn.execute(
                organizations.insert().values(
                    name="ΟΣ",
                    created_by="Sample data",
                    updated_by="Sample data",
                    created_at=now,
                    updated_at=now,
                )
            )
        with engine.connect() as conn:
            for query in ("Σ", "ς", "σ", "ΟΣ", "ος"):
                rows = (
                    conn.execute(
                        select(organizations.c.name).where(
                            case_insensitive_contains(organizations.c.name, query)
                        )
                    )
                    .scalars()
                    .all()
                )
                assert rows == ["ΟΣ"], query
    finally:
        engine.dispose()


def test_serialized_write_transaction_acquires_pg_advisory_lock() -> None:
    executed_sql: list[str] = []

    class FakeConn:
        def execute(self, stmt: object) -> None:
            executed_sql.append(str(stmt))

    class FakeBegin:
        def __enter__(self) -> FakeConn:
            return FakeConn()

        def __exit__(self, *_args: object) -> None:
            return None

    class FakePostgresEngine:
        dialect = type("Dialect", (), {"name": "postgresql"})()

        def begin(self) -> FakeBegin:
            return FakeBegin()

    with backend_db.serialized_write_transaction(
        cast(Engine, FakePostgresEngine()), backend_db.SEED_LOCK_KEY
    ):
        pass

    assert any("pg_advisory_xact_lock" in sql for sql in executed_sql)
