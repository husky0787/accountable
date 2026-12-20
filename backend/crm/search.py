from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy import asc, select

from backend.auth import get_current_user
from backend.db import (
    case_insensitive_contains,
    case_insensitive_sort_key,
    contacts,
    deals,
    organizations,
)

MAX_RESULTS_PER_GROUP = 5

router = APIRouter(
    prefix="/api/search",
    tags=["search"],
    dependencies=[Depends(get_current_user)],
)


@router.get("")
def search_records(
    request: Request,
    q: str = Query(default=""),
) -> dict[str, list[dict]]:
    term = q.strip()
    if not term:
        return {"organizations": [], "contacts": [], "deals": []}

    engine = request.app.state.engine
    with engine.connect() as conn:
        org_rows = (
            conn.execute(
                select(
                    organizations.c.id,
                    organizations.c.name,
                    organizations.c.industry,
                )
                .where(case_insensitive_contains(organizations.c.name, term))
                .order_by(
                    asc(case_insensitive_sort_key(organizations.c.name)),
                    asc(organizations.c.id),
                )
                .limit(MAX_RESULTS_PER_GROUP)
            )
            .mappings()
            .all()
        )

        contact_rows = (
            conn.execute(
                select(
                    contacts.c.id,
                    contacts.c.name,
                    contacts.c.status,
                    organizations.c.name.label("organization_name"),
                )
                .select_from(
                    contacts.outerjoin(
                        organizations,
                        contacts.c.organization_id == organizations.c.id,
                    )
                )
                .where(case_insensitive_contains(contacts.c.name, term))
                .order_by(
                    asc(case_insensitive_sort_key(contacts.c.name)),
                    asc(contacts.c.id),
                )
                .limit(MAX_RESULTS_PER_GROUP)
            )
            .mappings()
            .all()
        )

        deal_rows = (
            conn.execute(
                select(
                    deals.c.id,
                    deals.c.name,
                    deals.c.stage,
                    deals.c.value,
                    organizations.c.name.label("organization_name"),
                )
                .select_from(
                    deals.outerjoin(
                        organizations,
                        deals.c.organization_id == organizations.c.id,
                    )
                )
                .where(case_insensitive_contains(deals.c.name, term))
                .order_by(
                    asc(case_insensitive_sort_key(deals.c.name)),
                    asc(deals.c.id),
                )
                .limit(MAX_RESULTS_PER_GROUP)
            )
            .mappings()
            .all()
        )

    return {
        "organizations": [
            {
                "id": row["id"],
                "name": row["name"],
                "industry": row["industry"],
            }
            for row in org_rows
        ],
        "contacts": [
            {
                "id": row["id"],
                "name": row["name"],
                "organization_name": row["organization_name"],
                "status": row["status"],
            }
            for row in contact_rows
        ],
        "deals": [
            {
                "id": row["id"],
                "name": row["name"],
                "organization_name": row["organization_name"],
                "stage": row["stage"],
                "value": float(row["value"]),
            }
            for row in deal_rows
        ],
    }
