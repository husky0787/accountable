"""Enable Row-Level Security on all public tables in PostgreSQL.

Revision ID: 0003_enable_rls
Revises: 0002_add_attribution_columns
Create Date: 2026-04-15 00:10:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_enable_rls"
down_revision: str | Sequence[str] | None = "0002_add_attribution_columns"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Supabase exposes the public schema over PostgREST; enabling RLS with no
# anon/authenticated policies blocks direct browser access while FastAPI's
# direct database connection continues to operate normally.
RLS_TABLES = (
    "alembic_version",
    "organizations",
    "contacts",
    "deals",
    "activities",
)


def _set_rls(enable: bool) -> None:
    if op.get_context().dialect.name != "postgresql":
        return
    action = "ENABLE" if enable else "DISABLE"
    for table_name in RLS_TABLES:
        op.execute(
            sa.text(
                f'ALTER TABLE IF EXISTS public."{table_name}" '
                f"{action} ROW LEVEL SECURITY"
            )
        )


def upgrade() -> None:
    _set_rls(enable=True)


def downgrade() -> None:
    _set_rls(enable=False)
