from __future__ import annotations

from datetime import date, timedelta

from fastapi.testclient import TestClient


def test_dashboard_exact_math_funnel_charts_and_live_updates(
    client: TestClient,
) -> None:
    today = date.today()
    contact = client.post("/api/contacts", json={"name": "Elena Cho"}).json()

    # Create deals across all stages
    client.post(
        "/api/deals",
        json={
            "name": "D-New",
            "stage": "New",
            "value": 10000,
            "close_date": today.isoformat(),
        },
    )
    client.post(
        "/api/deals",
        json={
            "name": "D-Qual",
            "stage": "Qualified",
            "value": 20000,
            "close_date": today.isoformat(),
        },
    )
    prop_deal = client.post(
        "/api/deals",
        json={
            "name": "D-Prop",
            "stage": "Proposal",
            "value": 30000,
            "contact_id": contact["id"],
            "close_date": today.isoformat(),
        },
    ).json()
    client.post(
        "/api/deals",
        json={
            "name": "D-Neg",
            "stage": "Negotiation",
            "value": 40000,
            "close_date": today.isoformat(),
        },
    )
    client.post(
        "/api/deals",
        json={
            "name": "D-Won",
            "stage": "Won",
            "value": 50000,
            "close_date": today.isoformat(),
        },
    )
    client.post(
        "/api/deals",
        json={
            "name": "D-Lost",
            "stage": "Lost",
            "value": 99000,
            "close_date": today.isoformat(),
        },
    )

    # Add overdue, upcoming, and completed follow-ups
    client.post(
        "/api/activities",
        json={
            "type": "call",
            "description": "Overdue task",
            "contact_id": contact["id"],
            "follow_up_date": (today - timedelta(days=2)).isoformat(),
        },
    )
    client.post(
        "/api/activities",
        json={
            "type": "email",
            "description": "Upcoming task",
            "contact_id": contact["id"],
            "follow_up_date": (today + timedelta(days=3)).isoformat(),
        },
    )
    client.post(
        "/api/activities",
        json={
            "type": "note",
            "description": "Done task",
            "contact_id": contact["id"],
            "follow_up_date": (today - timedelta(days=5)).isoformat(),
            "follow_up_done": True,
        },
    )

    dash = client.get("/api/dashboard").json()
    kpis = dash["kpis"]

    # Open pipeline excludes Lost & Won: 10k + 20k + 30k + 40k = 100k
    assert kpis["open_pipeline_value"] == 100000.0
    # Expected: 10k*0.10 + 20k*0.25 + 30k*0.50 + 40k*0.75 = 51000
    assert kpis["open_expected_revenue"] == 51000.0
    assert kpis["won_deals_count"] == 1
    assert kpis["won_revenue_total"] == 50000.0

    # Tapered funnel excludes Lost (99k); total progression = 150k
    funnel_by_stage = {row["stage"]: row for row in dash["funnel"]}
    assert [row["stage"] for row in dash["funnel"]] == [
        "New",
        "Qualified",
        "Proposal",
        "Negotiation",
        "Won",
    ]
    assert funnel_by_stage["New"]["cumulative_value"] == 150000.0
    assert funnel_by_stage["New"]["current_value"] == 10000.0
    assert funnel_by_stage["Qualified"]["cumulative_value"] == 140000.0
    assert funnel_by_stage["Proposal"]["cumulative_value"] == 120000.0
    assert funnel_by_stage["Negotiation"]["cumulative_value"] == 90000.0
    assert funnel_by_stage["Won"]["cumulative_value"] == 50000.0

    # 6-month series always has 6 entries including $0 months
    assert len(dash["monthly_series"]) == 6
    assert dash["monthly_series"][0]["won_revenue"] == 0.0
    assert dash["monthly_series"][-1]["won_revenue"] == 50000.0
    assert dash["monthly_series"][-1]["won_count"] == 1
    assert dash["monthly_series"][-1]["open_count"] == 4
    assert dash["monthly_series"][-1]["lost_count"] == 1

    # Follow-ups exclude done items and sort ascending
    assert [f["description"] for f in dash["follow_ups"]] == [
        "Overdue task",
        "Upcoming task",
    ]
    assert dash["follow_ups"][0]["is_overdue"] is True
    assert dash["follow_ups"][1]["is_overdue"] is False

    # Move Proposal deal to Won -> updates KPIs, funnel, monthly chart, and activities
    client.patch(
        f"/api/deals/{prop_deal['id']}/move", json={"stage": "Won", "position": 0}
    )
    dash2 = client.get("/api/dashboard").json()
    assert dash2["kpis"]["open_pipeline_value"] == 70000.0
    assert dash2["kpis"]["won_deals_count"] == 2
    assert dash2["kpis"]["won_revenue_total"] == 80000.0
    assert dash2["monthly_series"][-1]["won_revenue"] == 80000.0
    assert dash2["recent_activities"][0]["type"] == "stage_change"
    assert dash2["recent_activities"][0]["description"] == "Moved from Proposal to Won"
    assert dash2["recent_activities"][0]["created_by"] == "Alex Chen"
    assert dash2["follow_ups"][0]["created_by"] == "Alex Chen"
    assert dash2["follow_ups"][0]["updated_by"] == "Alex Chen"


def test_dashboard_rejects_unauthenticated_request(
    unauthenticated_client: TestClient,
) -> None:
    assert unauthenticated_client.get("/api/dashboard").status_code == 401
