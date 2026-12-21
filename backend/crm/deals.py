from __future__ import annotations

from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import (
    Connection,
    and_,
    asc,
    delete,
    desc,
    func,
    insert,
    or_,
    select,
    update,
)

from backend.auth import CurrentUser, get_current_user
from backend.crm.activities import log_stage_change, serialize_activity
from backend.db import (
    PIPELINE_LOCK_KEY,
    activities,
    case_insensitive_contains,
    contacts,
    deals,
    inserted_id,
    organizations,
    serialized_write_transaction,
    utcnow,
)

DEAL_STAGES = ("New", "Qualified", "Proposal", "Negotiation", "Won", "Lost")
OPEN_STAGES = ("New", "Qualified", "Proposal", "Negotiation")
STAGE_DEFAULT_PROBABILITIES: dict[str, int] = {
    "New": 10,
    "Qualified": 25,
    "Proposal": 50,
    "Negotiation": 75,
    "Won": 100,
    "Lost": 0,
}

DealStage = Literal["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]

router = APIRouter(
    prefix="/api/deals",
    tags=["deals"],
    dependencies=[Depends(get_current_user)],
)


class DealCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=250)
    organization_id: int | None = None
    contact_id: int | None = None
    stage: DealStage = "New"
    value: float = Field(default=0.0, ge=0.0)
    probability: int | None = Field(default=None, ge=0, le=100)
    close_date: date | None = None

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Deal name is required")
        return cleaned


class DealUpdate(BaseModel):
    name: str | None = Field(default=None, max_length=250)
    organization_id: int | None = None
    contact_id: int | None = None
    stage: DealStage | None = None
    value: float | None = Field(default=None, ge=0.0)
    probability: int | None = Field(default=None, ge=0, le=100)
    close_date: date | None = None

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Deal name cannot be empty")
        return cleaned


class DealMove(BaseModel):
    stage: DealStage
    position: int = Field(..., ge=0)


def is_deal_overdue(stage: str, close_date: date | None) -> bool:
    return bool(
        stage in OPEN_STAGES and close_date is not None and close_date < date.today()
    )


def _serialize_deal(
    row: dict,
    *,
    organization_name: str | None = None,
    contact_name: str | None = None,
    activities_count: int = 0,
    sole_activities_count: int = 0,
) -> dict:
    value = float(row["value"])
    probability = int(row["probability"])
    close_date: date | None = row["close_date"]
    return {
        "id": row["id"],
        "name": row["name"],
        "organization_id": row["organization_id"],
        "organization_name": organization_name,
        "contact_id": row["contact_id"],
        "contact_name": contact_name,
        "stage": row["stage"],
        "value": value,
        "probability": probability,
        "expected_revenue": round(value * probability / 100.0, 2),
        "close_date": close_date.isoformat() if close_date else None,
        "is_overdue": is_deal_overdue(row["stage"], close_date),
        "position": int(row["position"]),
        "activities_count": int(activities_count),
        "sole_activities_count": int(sole_activities_count),
        "created_by": row["created_by"],
        "updated_by": row["updated_by"],
        "created_at": row["created_at"].isoformat(),
        "updated_at": row["updated_at"].isoformat(),
    }


def _stage_deal_ids(conn: Connection, stage: str) -> list[int]:
    rows = (
        conn.execute(
            select(deals.c.id)
            .where(deals.c.stage == stage)
            .order_by(asc(deals.c.position), asc(deals.c.id))
        )
        .scalars()
        .all()
    )
    return [int(item) for item in rows]


def _reindex_stage(conn: Connection, ordered_ids: list[int]) -> None:
    for index, deal_id in enumerate(ordered_ids):
        conn.execute(update(deals).where(deals.c.id == deal_id).values(position=index))


def _fetch_enriched_deal(conn: Connection, deal_id: int) -> dict | None:
    stmt = (
        select(
            deals,
            organizations.c.name.label("organization_name"),
            contacts.c.name.label("contact_name"),
        )
        .select_from(
            deals.outerjoin(
                organizations, deals.c.organization_id == organizations.c.id
            ).outerjoin(contacts, deals.c.contact_id == contacts.c.id)
        )
        .where(deals.c.id == deal_id)
    )
    row = conn.execute(stmt).mappings().first()
    if row is None:
        return None
    act_count = conn.execute(
        select(func.count())
        .select_from(activities)
        .where(activities.c.deal_id == deal_id)
    ).scalar_one()
    sole_act_count = conn.execute(
        select(func.count())
        .select_from(activities)
        .where(and_(activities.c.deal_id == deal_id, activities.c.contact_id.is_(None)))
    ).scalar_one()
    return _serialize_deal(
        dict(row),
        organization_name=row["organization_name"],
        contact_name=row["contact_name"],
        activities_count=act_count,
        sole_activities_count=sole_act_count,
    )


def _validate_deal_links(
    conn: Connection, organization_id: int | None, contact_id: int | None
) -> None:
    if organization_id is not None:
        exists = conn.execute(
            select(organizations.c.id).where(organizations.c.id == organization_id)
        ).first()
        if exists is None:
            raise HTTPException(status_code=404, detail="Organization not found")
    if contact_id is not None:
        exists = conn.execute(
            select(contacts.c.id).where(contacts.c.id == contact_id)
        ).first()
        if exists is None:
            raise HTTPException(status_code=404, detail="Contact not found")


@router.get("")
def list_deals(
    request: Request,
    search: str | None = Query(default=None),
    stage: str | None = Query(default=None),
    sort_by: str = Query(default="position"),
    sort_dir: str = Query(default="asc"),
) -> list[dict]:
    engine = request.app.state.engine

    act_subq = (
        select(
            activities.c.deal_id, func.count(activities.c.id).label("activities_count")
        )
        .group_by(activities.c.deal_id)
        .subquery()
    )
    sole_act_subq = (
        select(
            activities.c.deal_id,
            func.count(activities.c.id).label("sole_activities_count"),
        )
        .where(activities.c.contact_id.is_(None))
        .group_by(activities.c.deal_id)
        .subquery()
    )
    org_name_col = organizations.c.name.label("organization_name")
    contact_name_col = contacts.c.name.label("contact_name")
    act_count_col = func.coalesce(act_subq.c.activities_count, 0).label(
        "activities_count"
    )
    sole_act_count_col = func.coalesce(sole_act_subq.c.sole_activities_count, 0).label(
        "sole_activities_count"
    )

    stmt = select(
        deals, org_name_col, contact_name_col, act_count_col, sole_act_count_col
    ).select_from(
        deals.outerjoin(organizations, deals.c.organization_id == organizations.c.id)
        .outerjoin(contacts, deals.c.contact_id == contacts.c.id)
        .outerjoin(act_subq, deals.c.id == act_subq.c.deal_id)
        .outerjoin(sole_act_subq, deals.c.id == sole_act_subq.c.deal_id)
    )

    if stage and stage in DEAL_STAGES:
        stmt = stmt.where(deals.c.stage == stage)

    if search and search.strip():
        term = search.strip()
        stmt = stmt.where(
            or_(
                case_insensitive_contains(deals.c.name, term),
                case_insensitive_contains(organizations.c.name, term),
                case_insensitive_contains(contacts.c.name, term),
                case_insensitive_contains(deals.c.stage, term),
            )
        )

    sort_map = {
        "name": deals.c.name,
        "organization_name": org_name_col,
        "contact_name": contact_name_col,
        "stage": deals.c.stage,
        "value": deals.c.value,
        "probability": deals.c.probability,
        "close_date": deals.c.close_date,
        "position": deals.c.position,
        "created_at": deals.c.created_at,
    }
    order_col = sort_map.get(sort_by, deals.c.position)
    order_fn = desc if sort_dir.lower() == "desc" else asc
    stmt = stmt.order_by(order_fn(order_col), asc(deals.c.id))

    with engine.connect() as conn:
        rows = conn.execute(stmt).mappings().all()

    return [
        _serialize_deal(
            dict(row),
            organization_name=row["organization_name"],
            contact_name=row["contact_name"],
            activities_count=row["activities_count"],
            sole_activities_count=row["sole_activities_count"],
        )
        for row in rows
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_deal(
    payload: DealCreate, request: Request, current_user: CurrentUser
) -> dict:
    engine = request.app.state.engine
    now = utcnow()
    actor = current_user.display_name
    probability = (
        payload.probability
        if payload.probability is not None
        else STAGE_DEFAULT_PROBABILITIES[payload.stage]
    )

    with serialized_write_transaction(engine, PIPELINE_LOCK_KEY) as conn:
        _validate_deal_links(conn, payload.organization_id, payload.contact_id)
        existing_ids = _stage_deal_ids(conn, payload.stage)
        position = len(existing_ids)

        res = conn.execute(
            insert(deals).values(
                name=payload.name,
                organization_id=payload.organization_id,
                contact_id=payload.contact_id,
                stage=payload.stage,
                value=float(payload.value),
                probability=int(probability),
                close_date=payload.close_date,
                position=position,
                created_by=actor,
                updated_by=actor,
                created_at=now,
                updated_at=now,
            )
        )
        deal_id = inserted_id(res)
        created = _fetch_enriched_deal(conn, deal_id)
        assert created is not None
        return created


@router.get("/{deal_id}")
def get_deal(deal_id: int, request: Request) -> dict:
    engine = request.app.state.engine
    with engine.connect() as conn:
        base = _fetch_enriched_deal(conn, deal_id)
        if base is None:
            raise HTTPException(status_code=404, detail="Deal not found")

        org = None
        if base["organization_id"] is not None:
            org_row = (
                conn.execute(
                    select(organizations).where(
                        organizations.c.id == base["organization_id"]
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

        contact = None
        if base["contact_id"] is not None:
            contact_row = (
                conn.execute(
                    select(contacts).where(contacts.c.id == base["contact_id"])
                )
                .mappings()
                .first()
            )
            if contact_row is not None:
                contact = {
                    "id": contact_row["id"],
                    "name": contact_row["name"],
                    "email": contact_row["email"],
                    "phone": contact_row["phone"],
                    "job_title": contact_row["job_title"],
                    "status": contact_row["status"],
                }

        timeline_rows = (
            conn.execute(
                select(activities, contacts.c.name.label("contact_name"))
                .select_from(
                    activities.outerjoin(
                        contacts, activities.c.contact_id == contacts.c.id
                    )
                )
                .where(activities.c.deal_id == deal_id)
                .order_by(desc(activities.c.occurred_at), desc(activities.c.id))
            )
            .mappings()
            .all()
        )

    sole_activities_count = sum(1 for a in timeline_rows if a["contact_id"] is None)

    base["sole_activities_count"] = sole_activities_count
    base["organization"] = org
    base["contact"] = contact
    base["activities"] = [
        serialize_activity(
            dict(a),
            contact_name=a["contact_name"],
            deal_name=base["name"],
        )
        for a in timeline_rows
    ]
    return base


@router.put("/{deal_id}")
def update_deal(
    deal_id: int,
    payload: DealUpdate,
    request: Request,
    current_user: CurrentUser,
) -> dict:
    engine = request.app.state.engine
    now = utcnow()
    actor = current_user.display_name
    with serialized_write_transaction(engine, PIPELINE_LOCK_KEY) as conn:
        existing = (
            conn.execute(select(deals).where(deals.c.id == deal_id)).mappings().first()
        )
        if existing is None:
            raise HTTPException(status_code=404, detail="Deal not found")

        fields = payload.model_fields_set
        values: dict = {"updated_at": now, "updated_by": actor}

        if "name" in fields and payload.name is not None:
            values["name"] = payload.name
        if "organization_id" in fields:
            _validate_deal_links(conn, payload.organization_id, None)
            values["organization_id"] = payload.organization_id
        if "contact_id" in fields:
            _validate_deal_links(conn, None, payload.contact_id)
            values["contact_id"] = payload.contact_id
        if "value" in fields and payload.value is not None:
            values["value"] = float(payload.value)
        if "close_date" in fields:
            values["close_date"] = payload.close_date

        old_stage = existing["stage"]
        new_stage = (
            payload.stage
            if ("stage" in fields and payload.stage is not None)
            else old_stage
        )
        stage_changed = new_stage != old_stage

        if stage_changed:
            values["stage"] = new_stage
            if "probability" in fields and payload.probability is not None:
                values["probability"] = int(payload.probability)
            else:
                values["probability"] = STAGE_DEFAULT_PROBABILITIES[new_stage]

            if (
                new_stage in ("Won", "Lost")
                and "close_date" not in fields
                and (
                    existing["close_date"] is None
                    or existing["close_date"] > date.today()
                )
            ):
                values["close_date"] = date.today()

            # Move to end of new stage and compact old stage.
            old_ids = [
                did for did in _stage_deal_ids(conn, old_stage) if did != deal_id
            ]
            new_ids = _stage_deal_ids(conn, new_stage)
            values["position"] = len(new_ids)
            conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))
            _reindex_stage(conn, old_ids)
            _reindex_stage(conn, [*new_ids, deal_id])

            contact_id = values.get("contact_id", existing["contact_id"])
            log_stage_change(
                conn,
                deal_id=deal_id,
                contact_id=contact_id,
                old_stage=old_stage,
                new_stage=new_stage,
                actor=actor,
            )
        else:
            if "probability" in fields and payload.probability is not None:
                values["probability"] = int(payload.probability)
            conn.execute(update(deals).where(deals.c.id == deal_id).values(**values))

        updated = _fetch_enriched_deal(conn, deal_id)
        assert updated is not None
        return updated


@router.patch("/{deal_id}/move")
def move_deal(
    deal_id: int,
    payload: DealMove,
    request: Request,
    current_user: CurrentUser,
) -> dict:
    engine = request.app.state.engine
    now = utcnow()
    actor = current_user.display_name
    with serialized_write_transaction(engine, PIPELINE_LOCK_KEY) as conn:
        existing = (
            conn.execute(select(deals).where(deals.c.id == deal_id)).mappings().first()
        )
        if existing is None:
            raise HTTPException(status_code=404, detail="Deal not found")

        old_stage = existing["stage"]
        new_stage = payload.stage

        if new_stage == old_stage:
            ordered = [
                did for did in _stage_deal_ids(conn, old_stage) if did != deal_id
            ]
            target_idx = min(max(payload.position, 0), len(ordered))
            ordered.insert(target_idx, deal_id)
            _reindex_stage(conn, ordered)
            conn.execute(
                update(deals)
                .where(deals.c.id == deal_id)
                .values(updated_at=now, updated_by=actor)
            )
        else:
            old_ordered = [
                did for did in _stage_deal_ids(conn, old_stage) if did != deal_id
            ]
            new_ordered = [
                did for did in _stage_deal_ids(conn, new_stage) if did != deal_id
            ]
            target_idx = min(max(payload.position, 0), len(new_ordered))
            new_ordered.insert(target_idx, deal_id)

            move_values: dict = {
                "stage": new_stage,
                "probability": STAGE_DEFAULT_PROBABILITIES[new_stage],
                "position": target_idx,
                "updated_at": now,
                "updated_by": actor,
            }
            if new_stage in ("Won", "Lost") and (
                existing["close_date"] is None or existing["close_date"] > date.today()
            ):
                move_values["close_date"] = date.today()

            conn.execute(
                update(deals).where(deals.c.id == deal_id).values(**move_values)
            )
            _reindex_stage(conn, old_ordered)
            _reindex_stage(conn, new_ordered)

            log_stage_change(
                conn,
                deal_id=deal_id,
                contact_id=existing["contact_id"],
                old_stage=old_stage,
                new_stage=new_stage,
                actor=actor,
            )

        moved = _fetch_enriched_deal(conn, deal_id)
        assert moved is not None
        return moved


@router.delete("/{deal_id}")
def delete_deal(deal_id: int, request: Request) -> dict:
    engine = request.app.state.engine
    with serialized_write_transaction(engine, PIPELINE_LOCK_KEY) as conn:
        existing = (
            conn.execute(select(deals).where(deals.c.id == deal_id)).mappings().first()
        )
        if existing is None:
            raise HTTPException(status_code=404, detail="Deal not found")

        stage = existing["stage"]
        deleted_activities = conn.execute(
            delete(activities).where(
                and_(activities.c.deal_id == deal_id, activities.c.contact_id.is_(None))
            )
        ).rowcount
        unlinked_activities = conn.execute(
            update(activities)
            .where(
                and_(
                    activities.c.deal_id == deal_id,
                    activities.c.contact_id.is_not(None),
                )
            )
            .values(deal_id=None)
        ).rowcount
        conn.execute(delete(deals).where(deals.c.id == deal_id))
        remaining = _stage_deal_ids(conn, stage)
        _reindex_stage(conn, remaining)

    return {
        "deleted": True,
        "id": deal_id,
        "deleted_activities": int(deleted_activities or 0),
        "unlinked_activities": int(unlinked_activities or 0),
    }
