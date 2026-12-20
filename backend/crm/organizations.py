from __future__ import annotations

from datetime import date
from urllib.parse import urlparse

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import asc, delete, desc, func, insert, or_, select, update

from backend.auth import CurrentUser, get_current_user
from backend.db import (
    case_insensitive_contains,
    contacts,
    deals,
    inserted_id,
    organizations,
    utcnow,
)

OPEN_STAGES = ("New", "Qualified", "Proposal", "Negotiation")

router = APIRouter(
    prefix="/api/organizations",
    tags=["organizations"],
    dependencies=[Depends(get_current_user)],
)


def _validate_website(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    parsed = urlparse(cleaned)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError("Website must start with http:// or https://")
    return cleaned


class OrganizationCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    website: str | None = Field(default=None, max_length=500)
    industry: str | None = Field(default=None, max_length=120)
    notes: str | None = None

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Organization name is required")
        return cleaned

    @field_validator("website")
    @classmethod
    def validate_website(cls, value: str | None) -> str | None:
        return _validate_website(value)


class OrganizationUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=200)
    website: str | None = Field(default=None, max_length=500)
    industry: str | None = Field(default=None, max_length=120)
    notes: str | None = None

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Organization name cannot be empty")
        return cleaned

    @field_validator("website")
    @classmethod
    def validate_website(cls, value: str | None) -> str | None:
        return _validate_website(value)


def _serialize_org(row: dict, *, contacts_count: int = 0, deals_count: int = 0) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "website": row["website"],
        "industry": row["industry"],
        "notes": row["notes"],
        "contacts_count": int(contacts_count),
        "deals_count": int(deals_count),
        "created_by": row["created_by"],
        "updated_by": row["updated_by"],
        "created_at": row["created_at"].isoformat(),
        "updated_at": row["updated_at"].isoformat(),
    }


@router.get("")
def list_organizations(
    request: Request,
    search: str | None = Query(default=None),
    sort_by: str = Query(default="name"),
    sort_dir: str = Query(default="asc"),
) -> list[dict]:
    engine = request.app.state.engine

    contacts_subq = (
        select(
            contacts.c.organization_id,
            func.count(contacts.c.id).label("contacts_count"),
        )
        .group_by(contacts.c.organization_id)
        .subquery()
    )
    deals_subq = (
        select(
            deals.c.organization_id,
            func.count(deals.c.id).label("deals_count"),
        )
        .group_by(deals.c.organization_id)
        .subquery()
    )

    contacts_count_col = func.coalesce(contacts_subq.c.contacts_count, 0).label(
        "contacts_count"
    )
    deals_count_col = func.coalesce(deals_subq.c.deals_count, 0).label("deals_count")

    stmt = select(organizations, contacts_count_col, deals_count_col).select_from(
        organizations.outerjoin(
            contacts_subq, organizations.c.id == contacts_subq.c.organization_id
        ).outerjoin(deals_subq, organizations.c.id == deals_subq.c.organization_id)
    )

    if search and search.strip():
        term = search.strip()
        stmt = stmt.where(
            or_(
                case_insensitive_contains(organizations.c.name, term),
                case_insensitive_contains(organizations.c.industry, term),
                case_insensitive_contains(organizations.c.website, term),
                case_insensitive_contains(organizations.c.notes, term),
            )
        )

    sort_map = {
        "name": organizations.c.name,
        "industry": organizations.c.industry,
        "website": organizations.c.website,
        "contacts_count": contacts_count_col,
        "deals_count": deals_count_col,
        "created_at": organizations.c.created_at,
        "updated_at": organizations.c.updated_at,
    }
    order_col = sort_map.get(sort_by, organizations.c.name)
    order_fn = desc if sort_dir.lower() == "desc" else asc
    stmt = stmt.order_by(order_fn(order_col), asc(organizations.c.id))

    with engine.connect() as conn:
        rows = conn.execute(stmt).mappings().all()

    return [
        _serialize_org(
            dict(row),
            contacts_count=row["contacts_count"],
            deals_count=row["deals_count"],
        )
        for row in rows
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_organization(
    payload: OrganizationCreate, request: Request, current_user: CurrentUser
) -> dict:
    engine = request.app.state.engine
    now = utcnow()
    actor = current_user.display_name
    with engine.begin() as conn:
        res = conn.execute(
            insert(organizations).values(
                name=payload.name,
                website=payload.website.strip() if payload.website else None,
                industry=payload.industry.strip() if payload.industry else None,
                notes=payload.notes.strip() if payload.notes else None,
                created_by=actor,
                updated_by=actor,
                created_at=now,
                updated_at=now,
            )
        )
        org_id = inserted_id(res)
        row = (
            conn.execute(select(organizations).where(organizations.c.id == org_id))
            .mappings()
            .one()
        )
    return _serialize_org(dict(row), contacts_count=0, deals_count=0)


@router.get("/{org_id}")
def get_organization(org_id: int, request: Request) -> dict:
    engine = request.app.state.engine
    today = date.today()
    with engine.connect() as conn:
        org_row = (
            conn.execute(select(organizations).where(organizations.c.id == org_id))
            .mappings()
            .first()
        )
        if org_row is None:
            raise HTTPException(status_code=404, detail="Organization not found")

        linked_contacts = (
            conn.execute(
                select(contacts)
                .where(contacts.c.organization_id == org_id)
                .order_by(asc(contacts.c.name))
            )
            .mappings()
            .all()
        )

        linked_deals = (
            conn.execute(
                select(deals, contacts.c.name.label("contact_name"))
                .select_from(
                    deals.outerjoin(contacts, deals.c.contact_id == contacts.c.id)
                )
                .where(deals.c.organization_id == org_id)
                .order_by(desc(deals.c.value), asc(deals.c.name))
            )
            .mappings()
            .all()
        )

    result = _serialize_org(
        dict(org_row),
        contacts_count=len(linked_contacts),
        deals_count=len(linked_deals),
    )
    result["contacts"] = [
        {
            "id": c["id"],
            "name": c["name"],
            "email": c["email"],
            "phone": c["phone"],
            "job_title": c["job_title"],
            "organization_id": c["organization_id"],
            "organization_name": org_row["name"],
            "status": c["status"],
            "created_by": c["created_by"],
            "updated_by": c["updated_by"],
            "created_at": c["created_at"].isoformat(),
            "updated_at": c["updated_at"].isoformat(),
        }
        for c in linked_contacts
    ]
    result["deals"] = [
        {
            "id": d["id"],
            "name": d["name"],
            "organization_id": d["organization_id"],
            "organization_name": org_row["name"],
            "contact_id": d["contact_id"],
            "contact_name": d["contact_name"],
            "stage": d["stage"],
            "value": float(d["value"]),
            "probability": int(d["probability"]),
            "expected_revenue": round(
                float(d["value"]) * int(d["probability"]) / 100.0, 2
            ),
            "close_date": d["close_date"].isoformat() if d["close_date"] else None,
            "is_overdue": bool(
                d["stage"] in OPEN_STAGES
                and d["close_date"] is not None
                and d["close_date"] < today
            ),
            "position": int(d["position"]),
            "created_by": d["created_by"],
            "updated_by": d["updated_by"],
        }
        for d in linked_deals
    ]
    return result


@router.put("/{org_id}")
def update_organization(
    org_id: int,
    payload: OrganizationUpdate,
    request: Request,
    current_user: CurrentUser,
) -> dict:
    engine = request.app.state.engine
    now = utcnow()
    with engine.begin() as conn:
        existing = (
            conn.execute(select(organizations).where(organizations.c.id == org_id))
            .mappings()
            .first()
        )
        if existing is None:
            raise HTTPException(status_code=404, detail="Organization not found")

        fields = payload.model_fields_set
        values: dict = {"updated_at": now, "updated_by": current_user.display_name}
        if "name" in fields and payload.name is not None:
            values["name"] = payload.name
        if "website" in fields:
            values["website"] = payload.website.strip() if payload.website else None
        if "industry" in fields:
            values["industry"] = payload.industry.strip() if payload.industry else None
        if "notes" in fields:
            values["notes"] = payload.notes.strip() if payload.notes else None

        conn.execute(
            update(organizations).where(organizations.c.id == org_id).values(**values)
        )
        row = (
            conn.execute(select(organizations).where(organizations.c.id == org_id))
            .mappings()
            .one()
        )
        c_count = conn.execute(
            select(func.count())
            .select_from(contacts)
            .where(contacts.c.organization_id == org_id)
        ).scalar_one()
        d_count = conn.execute(
            select(func.count())
            .select_from(deals)
            .where(deals.c.organization_id == org_id)
        ).scalar_one()

    return _serialize_org(dict(row), contacts_count=c_count, deals_count=d_count)


@router.delete("/{org_id}")
def delete_organization(org_id: int, request: Request) -> dict:
    engine = request.app.state.engine
    with engine.begin() as conn:
        existing = conn.execute(
            select(organizations.c.id).where(organizations.c.id == org_id)
        ).first()
        if existing is None:
            raise HTTPException(status_code=404, detail="Organization not found")

        unlinked_contacts = conn.execute(
            update(contacts)
            .where(contacts.c.organization_id == org_id)
            .values(organization_id=None)
        ).rowcount
        unlinked_deals = conn.execute(
            update(deals)
            .where(deals.c.organization_id == org_id)
            .values(organization_id=None)
        ).rowcount
        conn.execute(delete(organizations).where(organizations.c.id == org_id))

    return {
        "deleted": True,
        "id": org_id,
        "unlinked_contacts": int(unlinked_contacts or 0),
        "unlinked_deals": int(unlinked_deals or 0),
    }
