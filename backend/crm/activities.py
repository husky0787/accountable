from __future__ import annotations

from datetime import UTC, date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field, field_validator, model_validator
from sqlalchemy import Connection, delete, insert, select, update

from backend.auth import CurrentUser, get_current_user
from backend.db import activities, contacts, deals, inserted_id, utcnow

ACTIVITY_TYPES = ("note", "call", "email", "stage_change")
MANUAL_ACTIVITY_TYPES = ("note", "call", "email")

ActivityType = Literal["note", "call", "email", "stage_change"]
ManualActivityType = Literal["note", "call", "email"]

router = APIRouter(
    prefix="/api/activities",
    tags=["activities"],
    dependencies=[Depends(get_current_user)],
)


def _to_naive_utc(dt: datetime) -> datetime:
    if dt.tzinfo is not None:
        return dt.astimezone(UTC).replace(tzinfo=None)
    return dt


class ActivityCreate(BaseModel):
    type: ManualActivityType = "note"
    description: str = Field(..., min_length=1)
    occurred_at: datetime | None = None
    contact_id: int | None = None
    deal_id: int | None = None
    follow_up_date: date | None = None
    follow_up_done: bool = False

    @field_validator("description")
    @classmethod
    def strip_description(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Description cannot be empty")
        return cleaned

    @model_validator(mode="after")
    def require_target_link(self) -> ActivityCreate:
        if self.contact_id is None and self.deal_id is None:
            raise ValueError("Activity must be linked to a contact or a deal")
        return self


class ActivityUpdate(BaseModel):
    type: ManualActivityType | None = None
    description: str | None = None
    occurred_at: datetime | None = None
    contact_id: int | None = None
    deal_id: int | None = None
    follow_up_date: date | None = None
    follow_up_done: bool | None = None

    @field_validator("description")
    @classmethod
    def strip_description(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Description cannot be empty")
        return cleaned


def serialize_activity(
    row: dict,
    *,
    contact_name: str | None = None,
    deal_name: str | None = None,
) -> dict:
    follow_up_date: date | None = row["follow_up_date"]
    follow_up_done: bool = bool(row["follow_up_done"])
    today = date.today()
    is_overdue = bool(
        follow_up_date is not None and not follow_up_done and follow_up_date < today
    )
    return {
        "id": row["id"],
        "type": row["type"],
        "description": row["description"],
        "occurred_at": row["occurred_at"].isoformat(),
        "contact_id": row["contact_id"],
        "contact_name": contact_name,
        "deal_id": row["deal_id"],
        "deal_name": deal_name,
        "follow_up_date": follow_up_date.isoformat() if follow_up_date else None,
        "follow_up_done": follow_up_done,
        "is_overdue": is_overdue,
        "created_by": row["created_by"],
        "updated_by": row["updated_by"],
        "created_at": row["created_at"].isoformat(),
        "updated_at": row["updated_at"].isoformat(),
    }


def log_stage_change(
    conn: Connection,
    *,
    deal_id: int,
    contact_id: int | None,
    old_stage: str,
    new_stage: str,
    actor: str,
) -> dict:
    """Insert an automatic stage_change activity inside an existing transaction."""
    now = utcnow()
    description = f"Moved from {old_stage} to {new_stage}"
    res = conn.execute(
        insert(activities).values(
            type="stage_change",
            description=description,
            occurred_at=now,
            contact_id=contact_id,
            deal_id=deal_id,
            follow_up_date=None,
            follow_up_done=False,
            created_by=actor,
            updated_by=actor,
            created_at=now,
            updated_at=now,
        )
    )
    new_id = inserted_id(res)
    row = (
        conn.execute(select(activities).where(activities.c.id == new_id))
        .mappings()
        .one()
    )
    return serialize_activity(dict(row))


def _fetch_enriched_activity(conn: Connection, activity_id: int) -> dict | None:
    stmt = (
        select(
            activities,
            contacts.c.name.label("contact_name"),
            deals.c.name.label("deal_name"),
        )
        .select_from(
            activities.outerjoin(
                contacts, activities.c.contact_id == contacts.c.id
            ).outerjoin(deals, activities.c.deal_id == deals.c.id)
        )
        .where(activities.c.id == activity_id)
    )
    row = conn.execute(stmt).mappings().first()
    if row is None:
        return None
    return serialize_activity(
        dict(row),
        contact_name=row["contact_name"],
        deal_name=row["deal_name"],
    )


def _validate_links(
    conn: Connection, contact_id: int | None, deal_id: int | None
) -> None:
    if contact_id is not None:
        exists = conn.execute(
            select(contacts.c.id).where(contacts.c.id == contact_id)
        ).first()
        if exists is None:
            raise HTTPException(status_code=404, detail="Contact not found")
    if deal_id is not None:
        exists = conn.execute(select(deals.c.id).where(deals.c.id == deal_id)).first()
        if exists is None:
            raise HTTPException(status_code=404, detail="Deal not found")


@router.post("", status_code=status.HTTP_201_CREATED)
def create_activity(
    payload: ActivityCreate, request: Request, current_user: CurrentUser
) -> dict:
    engine = request.app.state.engine
    now = utcnow()
    actor = current_user.display_name
    occurred_at = (
        _to_naive_utc(payload.occurred_at) if payload.occurred_at is not None else now
    )

    with engine.begin() as conn:
        _validate_links(conn, payload.contact_id, payload.deal_id)
        res = conn.execute(
            insert(activities).values(
                type=payload.type,
                description=payload.description,
                occurred_at=occurred_at,
                contact_id=payload.contact_id,
                deal_id=payload.deal_id,
                follow_up_date=payload.follow_up_date,
                follow_up_done=payload.follow_up_done,
                created_by=actor,
                updated_by=actor,
                created_at=now,
                updated_at=now,
            )
        )
        activity_id = inserted_id(res)
        created = _fetch_enriched_activity(conn, activity_id)
        assert created is not None
        return created


@router.put("/{activity_id}")
def update_activity(
    activity_id: int,
    payload: ActivityUpdate,
    request: Request,
    current_user: CurrentUser,
) -> dict:
    engine = request.app.state.engine
    now = utcnow()

    with engine.begin() as conn:
        existing = (
            conn.execute(select(activities).where(activities.c.id == activity_id))
            .mappings()
            .first()
        )
        if existing is None:
            raise HTTPException(status_code=404, detail="Activity not found")

        if existing["type"] == "stage_change":
            raise HTTPException(
                status_code=400,
                detail="Automatic stage change activities cannot be edited",
            )

        fields = payload.model_fields_set
        values: dict = {"updated_at": now, "updated_by": current_user.display_name}

        if "type" in fields and payload.type is not None:
            values["type"] = payload.type
        if "description" in fields and payload.description is not None:
            values["description"] = payload.description
        if "occurred_at" in fields and payload.occurred_at is not None:
            values["occurred_at"] = _to_naive_utc(payload.occurred_at)
        if "contact_id" in fields:
            _validate_links(conn, payload.contact_id, None)
            values["contact_id"] = payload.contact_id
        if "deal_id" in fields:
            _validate_links(conn, None, payload.deal_id)
            values["deal_id"] = payload.deal_id

        final_contact_id = (
            values["contact_id"] if "contact_id" in values else existing["contact_id"]
        )
        final_deal_id = (
            values["deal_id"] if "deal_id" in values else existing["deal_id"]
        )
        if final_contact_id is None and final_deal_id is None:
            raise HTTPException(
                status_code=422, detail="Activity must be linked to a contact or a deal"
            )
        if "follow_up_date" in fields:
            values["follow_up_date"] = payload.follow_up_date
        if "follow_up_done" in fields and payload.follow_up_done is not None:
            values["follow_up_done"] = payload.follow_up_done

        conn.execute(
            update(activities).where(activities.c.id == activity_id).values(**values)
        )
        updated = _fetch_enriched_activity(conn, activity_id)
        assert updated is not None
        return updated


@router.delete("/{activity_id}")
def delete_activity(activity_id: int, request: Request) -> dict:
    engine = request.app.state.engine
    with engine.begin() as conn:
        existing = conn.execute(
            select(activities.c.id).where(activities.c.id == activity_id)
        ).first()
        if existing is None:
            raise HTTPException(status_code=404, detail="Activity not found")
        conn.execute(delete(activities).where(activities.c.id == activity_id))
    return {"deleted": True, "id": activity_id}
