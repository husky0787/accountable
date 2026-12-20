from __future__ import annotations

from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import and_, asc, delete, desc, func, insert, or_, select, update

from backend.auth import CurrentUser, get_current_user
from backend.crm.activities import serialize_activity
from backend.db import (
    activities,
    case_insensitive_contains,
    contacts,
    deals,
    inserted_id,
    organizations,
    utcnow,
)

CONTACT_STATUSES = ("lead", "qualified", "customer")
OPEN_STAGES = ("New", "Qualified", "Proposal", "Negotiation")

ContactStatus = Literal["lead", "qualified", "customer"]

router = APIRouter(
    prefix="/api/contacts",
    tags=["contacts"],
    dependencies=[Depends(get_current_user)],
)


class ContactCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=50)
    job_title: str | None = Field(default=None, max_length=150)
    organization_id: int | None = None
    status: ContactStatus = "lead"

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Contact name is required")
        return cleaned


class ContactUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=200)
    email: str | None = Field(default=None, max_length=255)
    phone: str | None = Field(default=None, max_length=50)
    job_title: str | None = Field(default=None, max_length=150)
    organization_id: int | None = None
    status: ContactStatus | None = None

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Contact name cannot be empty")
        return cleaned


def _serialize_contact(
    row: dict,
    *,
    organization_name: str | None = None,
    deals_count: int = 0,
    activities_count: int = 0,
    sole_activities_count: int = 0,
) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "email": row["email"],
        "phone": row["phone"],
        "job_title": row["job_title"],
        "organization_id": row["organization_id"],
        "organization_name": organization_name,
        "status": row["status"],
        "deals_count": int(deals_count),
        "activities_count": int(activities_count),
        "sole_activities_count": int(sole_activities_count),
        "created_by": row["created_by"],
        "updated_by": row["updated_by"],
        "created_at": row["created_at"].isoformat(),
        "updated_at": row["updated_at"].isoformat(),
    }


@router.get("")
def list_contacts(
    request: Request,
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    sort_by: str = Query(default="name"),
    sort_dir: str = Query(default="asc"),
) -> list[dict]:
    engine = request.app.state.engine

    deals_subq = (
        select(deals.c.contact_id, func.count(deals.c.id).label("deals_count"))
        .group_by(deals.c.contact_id)
        .subquery()
    )
    act_subq = (
        select(
            activities.c.contact_id,
            func.count(activities.c.id).label("activities_count"),
        )
        .group_by(activities.c.contact_id)
        .subquery()
    )
    sole_act_subq = (
        select(
            activities.c.contact_id,
            func.count(activities.c.id).label("sole_activities_count"),
        )
        .where(activities.c.deal_id.is_(None))
        .group_by(activities.c.contact_id)
        .subquery()
    )

    org_name_col = organizations.c.name.label("organization_name")
    deals_count_col = func.coalesce(deals_subq.c.deals_count, 0).label("deals_count")
    act_count_col = func.coalesce(act_subq.c.activities_count, 0).label(
        "activities_count"
    )
    sole_act_count_col = func.coalesce(sole_act_subq.c.sole_activities_count, 0).label(
        "sole_activities_count"
    )

    stmt = select(
        contacts, org_name_col, deals_count_col, act_count_col, sole_act_count_col
    ).select_from(
        contacts.outerjoin(
            organizations, contacts.c.organization_id == organizations.c.id
        )
        .outerjoin(deals_subq, contacts.c.id == deals_subq.c.contact_id)
        .outerjoin(act_subq, contacts.c.id == act_subq.c.contact_id)
        .outerjoin(sole_act_subq, contacts.c.id == sole_act_subq.c.contact_id)
    )

    if status_filter and status_filter.strip().lower() in CONTACT_STATUSES:
        stmt = stmt.where(contacts.c.status == status_filter.strip().lower())

    if search and search.strip():
        term = search.strip()
        stmt = stmt.where(
            or_(
                case_insensitive_contains(contacts.c.name, term),
                case_insensitive_contains(contacts.c.email, term),
                case_insensitive_contains(contacts.c.phone, term),
                case_insensitive_contains(contacts.c.job_title, term),
                case_insensitive_contains(organizations.c.name, term),
            )
        )

    sort_map = {
        "name": contacts.c.name,
        "status": contacts.c.status,
        "job_title": contacts.c.job_title,
        "organization_name": org_name_col,
        "email": contacts.c.email,
        "phone": contacts.c.phone,
        "created_at": contacts.c.created_at,
    }
    order_col = sort_map.get(sort_by, contacts.c.name)
    order_fn = desc if sort_dir.lower() == "desc" else asc
    stmt = stmt.order_by(order_fn(order_col), asc(contacts.c.id))

    with engine.connect() as conn:
        rows = conn.execute(stmt).mappings().all()

    return [
        _serialize_contact(
            dict(row),
            organization_name=row["organization_name"],
            deals_count=row["deals_count"],
            activities_count=row["activities_count"],
            sole_activities_count=row["sole_activities_count"],
        )
        for row in rows
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_contact(
    payload: ContactCreate, request: Request, current_user: CurrentUser
) -> dict:
    engine = request.app.state.engine
    now = utcnow()
    actor = current_user.display_name
    with engine.begin() as conn:
        org_name: str | None = None
        if payload.organization_id is not None:
            org = (
                conn.execute(
                    select(organizations.c.id, organizations.c.name).where(
                        organizations.c.id == payload.organization_id
                    )
                )
                .mappings()
                .first()
            )
            if org is None:
                raise HTTPException(status_code=404, detail="Organization not found")
            org_name = org["name"]

        res = conn.execute(
            insert(contacts).values(
                name=payload.name,
                email=payload.email.strip() if payload.email else None,
                phone=payload.phone.strip() if payload.phone else None,
                job_title=payload.job_title.strip() if payload.job_title else None,
                organization_id=payload.organization_id,
                status=payload.status,
                created_by=actor,
                updated_by=actor,
                created_at=now,
                updated_at=now,
            )
        )
        contact_id = inserted_id(res)
        row = (
            conn.execute(select(contacts).where(contacts.c.id == contact_id))
            .mappings()
            .one()
        )

    return _serialize_contact(dict(row), organization_name=org_name)


@router.get("/{contact_id}")
def get_contact(contact_id: int, request: Request) -> dict:
    engine = request.app.state.engine
    today = date.today()
    with engine.connect() as conn:
        row = (
            conn.execute(select(contacts).where(contacts.c.id == contact_id))
            .mappings()
            .first()
        )
        if row is None:
            raise HTTPException(status_code=404, detail="Contact not found")

        org = None
        if row["organization_id"] is not None:
            org_row = (
                conn.execute(
                    select(organizations).where(
                        organizations.c.id == row["organization_id"]
                    )
                )
                .mappings()
                .first()
            )
            if org_row is not None:
                org = {
                    "id": org_row["id"],
                    "name": org_row["name"],
                    "industry": org_row["industry"],
                    "website": org_row["website"],
                }

        linked_deals = (
            conn.execute(
                select(deals, organizations.c.name.label("organization_name"))
                .select_from(
                    deals.outerjoin(
                        organizations, deals.c.organization_id == organizations.c.id
                    )
                )
                .where(deals.c.contact_id == contact_id)
                .order_by(desc(deals.c.value), asc(deals.c.name))
            )
            .mappings()
            .all()
        )

        timeline_rows = (
            conn.execute(
                select(activities, deals.c.name.label("deal_name"))
                .select_from(
                    activities.outerjoin(deals, activities.c.deal_id == deals.c.id)
                )
                .where(activities.c.contact_id == contact_id)
                .order_by(desc(activities.c.occurred_at), desc(activities.c.id))
            )
            .mappings()
            .all()
        )

    sole_activities_count = sum(1 for a in timeline_rows if a["deal_id"] is None)

    result = _serialize_contact(
        dict(row),
        organization_name=org["name"] if org else None,
        deals_count=len(linked_deals),
        activities_count=len(timeline_rows),
        sole_activities_count=sole_activities_count,
    )
    result["organization"] = org
    result["deals"] = [
        {
            "id": d["id"],
            "name": d["name"],
            "organization_id": d["organization_id"],
            "organization_name": d["organization_name"],
            "contact_id": d["contact_id"],
            "contact_name": row["name"],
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
    result["activities"] = [
        serialize_activity(
            dict(a),
            contact_name=row["name"],
            deal_name=a["deal_name"],
        )
        for a in timeline_rows
    ]
    return result


@router.put("/{contact_id}")
def update_contact(
    contact_id: int,
    payload: ContactUpdate,
    request: Request,
    current_user: CurrentUser,
) -> dict:
    engine = request.app.state.engine
    now = utcnow()
    with engine.begin() as conn:
        existing = (
            conn.execute(select(contacts).where(contacts.c.id == contact_id))
            .mappings()
            .first()
        )
        if existing is None:
            raise HTTPException(status_code=404, detail="Contact not found")

        fields = payload.model_fields_set
        values: dict = {"updated_at": now, "updated_by": current_user.display_name}
        if "name" in fields and payload.name is not None:
            values["name"] = payload.name
        if "email" in fields:
            values["email"] = payload.email.strip() if payload.email else None
        if "phone" in fields:
            values["phone"] = payload.phone.strip() if payload.phone else None
        if "job_title" in fields:
            values["job_title"] = (
                payload.job_title.strip() if payload.job_title else None
            )
        if "organization_id" in fields:
            if payload.organization_id is not None:
                org_exists = conn.execute(
                    select(organizations.c.id).where(
                        organizations.c.id == payload.organization_id
                    )
                ).first()
                if org_exists is None:
                    raise HTTPException(
                        status_code=404, detail="Organization not found"
                    )
            values["organization_id"] = payload.organization_id
        if "status" in fields and payload.status is not None:
            values["status"] = payload.status

        conn.execute(
            update(contacts).where(contacts.c.id == contact_id).values(**values)
        )
        row = (
            conn.execute(select(contacts).where(contacts.c.id == contact_id))
            .mappings()
            .one()
        )
        org_name = None
        if row["organization_id"] is not None:
            org_name = conn.execute(
                select(organizations.c.name).where(
                    organizations.c.id == row["organization_id"]
                )
            ).scalar_one_or_none()
        d_count = conn.execute(
            select(func.count())
            .select_from(deals)
            .where(deals.c.contact_id == contact_id)
        ).scalar_one()
        a_count = conn.execute(
            select(func.count())
            .select_from(activities)
            .where(activities.c.contact_id == contact_id)
        ).scalar_one()
        sole_a_count = conn.execute(
            select(func.count())
            .select_from(activities)
            .where(
                and_(
                    activities.c.contact_id == contact_id,
                    activities.c.deal_id.is_(None),
                )
            )
        ).scalar_one()

    return _serialize_contact(
        dict(row),
        organization_name=org_name,
        deals_count=d_count,
        activities_count=a_count,
        sole_activities_count=sole_a_count,
    )


@router.delete("/{contact_id}")
def delete_contact(contact_id: int, request: Request) -> dict:
    engine = request.app.state.engine
    with engine.begin() as conn:
        existing = conn.execute(
            select(contacts.c.id).where(contacts.c.id == contact_id)
        ).first()
        if existing is None:
            raise HTTPException(status_code=404, detail="Contact not found")

        unlinked_deals = conn.execute(
            update(deals)
            .where(deals.c.contact_id == contact_id)
            .values(contact_id=None)
        ).rowcount
        deleted_activities = conn.execute(
            delete(activities).where(
                and_(
                    activities.c.contact_id == contact_id,
                    activities.c.deal_id.is_(None),
                )
            )
        ).rowcount
        unlinked_activities = conn.execute(
            update(activities)
            .where(
                and_(
                    activities.c.contact_id == contact_id,
                    activities.c.deal_id.is_not(None),
                )
            )
            .values(contact_id=None)
        ).rowcount
        conn.execute(delete(contacts).where(contacts.c.id == contact_id))

    return {
        "deleted": True,
        "id": contact_id,
        "unlinked_deals": int(unlinked_deals or 0),
        "deleted_activities": int(deleted_activities or 0),
        "unlinked_activities": int(unlinked_activities or 0),
    }
