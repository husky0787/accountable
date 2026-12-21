"""Add created_by and updated_by attribution columns.

Revision ID: 0002_add_attribution_columns
Revises: 0001_initial_schema
Create Date: 2026-04-15 00:05:00
"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_add_attribution_columns"
down_revision: str | Sequence[str] | None = "0001_initial_schema"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ATTRIBUTION_TABLES = ("organizations", "contacts", "deals", "activities")
DEFAULT_ACTOR = "Sample data"


def upgrade() -> None:
    for table_name in ATTRIBUTION_TABLES:
        with op.batch_alter_table(table_name) as batch_op:
            batch_op.add_column(
                sa.Column(
                    "created_by",
                    sa.String(length=255),
                    nullable=False,
                    server_default=DEFAULT_ACTOR,
                )
            )
            batch_op.add_column(
                sa.Column(
                    "updated_by",
                    sa.String(length=255),
                    nullable=False,
                    server_default=DEFAULT_ACTOR,
                )
            )


def downgrade() -> None:
    for table_name in reversed(ATTRIBUTION_TABLES):
        with op.batch_alter_table(table_name) as batch_op:
            batch_op.drop_column("updated_by")
            batch_op.drop_column("created_by")
