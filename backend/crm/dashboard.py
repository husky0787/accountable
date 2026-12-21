from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends, Request
from sqlalchemy import and_, asc, desc, select

from backend.auth import get_current_user
from backend.crm.activities import serialize_activity
from backend.crm.deals import OPEN_STAGES, STAGE_DEFAULT_PROBABILITIES, is_deal_overdue
from backend.db import activities, contacts, deals

FUNNEL_STAGES = ("New", "Qualified", "Proposal", "Negotiation", "Won")
MONTH_ABBR = (
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
)

router = APIRouter(
    prefix="/api/dashboard",
    tags=["dashboard"],
    dependencies=[Depends(get_current_user)],
)


def _last_six_months(today: date) -> list[tuple[int, int, str, str]]:
    """Return list of (year, month, 'YYYY-MM', 'Mon') for the last 6 calendar months."""
    result: list[tuple[int, int, str, str]] = []
    base_total = today.year * 12 + (today.month - 1)
    for offset in range(-5, 1):
        total = base_total + offset
        year = total // 12
        month = (total % 12) + 1
        result.append((year, month, f"{year:04d}-{month:02d}", MONTH_ABBR[month - 1]))
    return result


@router.get("")
def get_dashboard(request: Request) -> dict:
    engine = request.app.state.engine
    today = date.today()
    due_soon_cutoff = today + timedelta(days=2)

    with engine.connect() as conn:
        deal_rows = conn.execute(select(deals)).mappings().all()

        recent_rows = (
            conn.execute(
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
                .order_by(desc(activities.c.occurred_at), desc(activities.c.id))
                .limit(12)
            )
            .mappings()
            .all()
        )

        follow_up_rows = (
            conn.execute(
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
                .where(
                    and_(
                        activities.c.follow_up_date.is_not(None),
                        activities.c.follow_up_done.is_(False),
                    )
                )
                .order_by(asc(activities.c.follow_up_date), asc(activities.c.id))
            )
            .mappings()
            .all()
        )

    open_deals = [d for d in deal_rows if d["stage"] in OPEN_STAGES]
    won_deals = [d for d in deal_rows if d["stage"] == "Won"]

    open_pipeline_value = round(sum(float(d["value"]) for d in open_deals), 2)
    open_expected_revenue = round(
        sum(float(d["value"]) * int(d["probability"]) / 100.0 for d in open_deals), 2
    )
    won_deals_count = len(won_deals)
    won_revenue_total = round(sum(float(d["value"]) for d in won_deals), 2)
    average_won_value = (
        round(won_revenue_total / won_deals_count, 2) if won_deals_count > 0 else 0.0
    )

    won_this_month = [
        d
        for d in won_deals
        if d["close_date"] is not None
        and d["close_date"].year == today.year
        and d["close_date"].month == today.month
    ]
    won_this_month_revenue = round(sum(float(d["value"]) for d in won_this_month), 2)
    won_this_month_count = len(won_this_month)
    overdue_deals_count = sum(
        1 for d in open_deals if is_deal_overdue(d["stage"], d["close_date"])
    )

    # Tapered funnel: New -> Qualified -> Proposal -> Negotiation -> Won (Lost excluded)
    stage_index = {stage: idx for idx, stage in enumerate(FUNNEL_STAGES)}
    progression_deals = [d for d in deal_rows if d["stage"] in stage_index]
    total_progression_value = sum(float(d["value"]) for d in progression_deals)

    funnel = []
    for idx, stage in enumerate(FUNNEL_STAGES):
        in_stage = [d for d in progression_deals if d["stage"] == stage]
        reached = [d for d in progression_deals if stage_index[d["stage"]] >= idx]
        current_value = round(sum(float(d["value"]) for d in in_stage), 2)
        cumulative_value = round(sum(float(d["value"]) for d in reached), 2)
        conversion_pct = (
            round((cumulative_value / total_progression_value) * 100.0, 1)
            if total_progression_value > 0
            else 0.0
        )
        funnel.append(
            {
                "stage": stage,
                "default_probability": STAGE_DEFAULT_PROBABILITIES[stage],
                "current_count": len(in_stage),
                "current_value": current_value,
                "cumulative_count": len(reached),
                "cumulative_value": cumulative_value,
                "conversion_pct": conversion_pct,
            }
        )

    # 6-month series for revenue line chart & deal count grouped bar chart
    months = _last_six_months(today)
    monthly_map: dict[str, dict] = {
        key: {
            "month": key,
            "label": label,
            "won_revenue": 0.0,
            "expected_revenue": 0.0,
            "won_count": 0,
            "open_count": 0,
            "lost_count": 0,
        }
        for _, _, key, label in months
    }

    for d in deal_rows:
        ref_date: date = d["close_date"] or d["created_at"].date()
        key = f"{ref_date.year:04d}-{ref_date.month:02d}"
        if key not in monthly_map:
            continue
        bucket = monthly_map[key]
        val = float(d["value"])
        prob = int(d["probability"])
        if d["stage"] == "Won":
            bucket["won_revenue"] = round(bucket["won_revenue"] + val, 2)
            bucket["expected_revenue"] = round(bucket["expected_revenue"] + val, 2)
            bucket["won_count"] += 1
        elif d["stage"] == "Lost":
            bucket["lost_count"] += 1
        else:
            bucket["expected_revenue"] = round(
                bucket["expected_revenue"] + (val * prob / 100.0), 2
            )
            bucket["open_count"] += 1

    monthly_series = [monthly_map[key] for _, _, key, _ in months]

    recent_activities = [
        serialize_activity(
            dict(row),
            contact_name=row["contact_name"],
            deal_name=row["deal_name"],
        )
        for row in recent_rows
    ]

    follow_ups = []
    for row in follow_up_rows:
        item = serialize_activity(
            dict(row),
            contact_name=row["contact_name"],
            deal_name=row["deal_name"],
        )
        fdate: date = row["follow_up_date"]
        if fdate < today:
            item["due_status"] = "overdue"
        elif fdate <= due_soon_cutoff:
            item["due_status"] = "due_soon"
        else:
            item["due_status"] = "upcoming"
        follow_ups.append(item)

    return {
        "kpis": {
            "open_pipeline_value": open_pipeline_value,
            "open_expected_revenue": open_expected_revenue,
            "open_deals_count": len(open_deals),
            "won_deals_count": won_deals_count,
            "won_revenue_total": won_revenue_total,
            "won_this_month_revenue": won_this_month_revenue,
            "won_this_month_count": won_this_month_count,
            "average_won_value": average_won_value,
            "overdue_deals_count": overdue_deals_count,
        },
        "funnel": funnel,
        "monthly_series": monthly_series,
        "recent_activities": recent_activities,
        "follow_ups": follow_ups,
    }
