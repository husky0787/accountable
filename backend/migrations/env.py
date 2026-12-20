from __future__ import annotations

from alembic import context
from sqlalchemy import Connection

from backend.db import create_db_engine, metadata

config = context.config


def _run_with_connection(connection: Connection) -> None:
    context.configure(
        connection=connection,
        target_metadata=metadata,
        render_as_batch=connection.dialect.name == "sqlite",
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    provided = config.attributes.get("connection")
    if isinstance(provided, Connection):
        _run_with_connection(provided)
        return
    engine = create_db_engine()
    try:
        with engine.begin() as connection:
            _run_with_connection(connection)
    finally:
        engine.dispose()


run_migrations_online()
