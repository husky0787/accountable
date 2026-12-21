from __future__ import annotations

from collections.abc import Callable
from datetime import date, timedelta

from fastapi.testclient import TestClient


def test_deal_defaults_overdue_and_probability_rules(client: TestClient) -> None:
    contact = client.post("/api/contacts", json={"name": "Nora King"}).json()
    yesterday = (date.today() - timedelta(days=1)).isoformat()
    tomorrow = (date.today() + timedelta(days=5)).isoformat()

    # Default probability per stage + overdue check
    d1 = client.post(
        "/api/deals",
        json={
            "name": "Deal One",
            "contact_id": contact["id"],
            "stage": "Qualified",
            "value": 40000,
            "close_date": yesterday,
        },
    ).json()
    assert d1["probability"] == 25
    assert d1["position"] == 0
    assert d1["is_overdue"] is True

    # Past-date Won deal is never overdue
    won_deal = client.post(
        "/api/deals",
        json={
            "name": "Won Deal",
            "stage": "Won",
            "value": 20000,
            "close_date": yesterday,
        },
    ).json()
    assert won_deal["probability"] == 100
    assert won_deal["is_overdue"] is False

    # Past-date Lost deal is never overdue
    lost_deal = client.post(
        "/api/deals",
        json={
            "name": "Lost Deal",
            "stage": "Lost",
            "value": 15000,
            "close_date": yesterday,
        },
    ).json()
    assert lost_deal["probability"] == 0
    assert lost_deal["is_overdue"] is False

    # Editing probability without changing stage preserves manual override
    custom = client.put(
        f"/api/deals/{d1['id']}",
        json={"probability": 60, "close_date": tomorrow},
    ).json()
    assert custom["stage"] == "Qualified"
    assert custom["probability"] == 60
    assert custom["is_overdue"] is False

    # Changing stage via PUT updates probability to default and logs stage_change
    moved = client.put(f"/api/deals/{d1['id']}", json={"stage": "Proposal"}).json()
    assert moved["stage"] == "Proposal"
    assert moved["probability"] == 50

    detail = client.get(f"/api/deals/{d1['id']}").json()
    assert len(detail["activities"]) == 1
    assert detail["activities"][0]["type"] == "stage_change"
    assert detail["activities"][0]["description"] == "Moved from Qualified to Proposal"
    assert detail["activities"][0]["contact_id"] == contact["id"]

    # Stage change also shows on contact's timeline
    contact_detail = client.get(f"/api/contacts/{contact['id']}").json()
    assert any(
        a["type"] == "stage_change"
        and a["description"] == "Moved from Qualified to Proposal"
        for a in contact_detail["activities"]
    )


def test_pipeline_move_reordering_and_delete_cleanup(client: TestClient) -> None:
    contact = client.post("/api/contacts", json={"name": "Owen West"}).json()

    a = client.post(
        "/api/deals", json={"name": "A", "stage": "New", "value": 1000}
    ).json()
    b = client.post(
        "/api/deals", json={"name": "B", "stage": "New", "value": 2000}
    ).json()
    c = client.post(
        "/api/deals",
        json={"name": "C", "stage": "New", "value": 3000, "contact_id": contact["id"]},
    ).json()

    assert [a["position"], b["position"], c["position"]] == [0, 1, 2]

    # Move C to index 0 within New
    client.patch(f"/api/deals/{c['id']}/move", json={"stage": "New", "position": 0})
    new_deals = client.get("/api/deals", params={"stage": "New"}).json()
    assert [d["name"] for d in new_deals] == ["C", "A", "B"]
    assert [d["position"] for d in new_deals] == [0, 1, 2]

    # Move C down to index 2 (last)
    client.patch(f"/api/deals/{c['id']}/move", json={"stage": "New", "position": 2})
    new_deals = client.get("/api/deals", params={"stage": "New"}).json()
    assert [d["name"] for d in new_deals] == ["A", "B", "C"]
    assert [d["position"] for d in new_deals] == [0, 1, 2]

    # Move C across to empty Negotiation column
    moved = client.patch(
        f"/api/deals/{c['id']}/move", json={"stage": "Negotiation", "position": 0}
    ).json()
    assert moved["stage"] == "Negotiation"
    assert moved["probability"] == 75
    assert moved["position"] == 0

    # Source column compacted 0..1
    remaining_new = client.get("/api/deals", params={"stage": "New"}).json()
    assert [d["position"] for d in remaining_new] == [0, 1]

    # Add a sole-deal activity to C, then delete C
    client.post(
        "/api/activities",
        json={"type": "note", "description": "Sole deal note", "deal_id": c["id"]},
    )
    deals_list = client.get("/api/deals").json()
    c_listed = next(d for d in deals_list if d["id"] == c["id"])
    assert c_listed["activities_count"] == 2
    assert c_listed["sole_activities_count"] == 1

    deleted = client.delete(f"/api/deals/{c['id']}").json()
    assert deleted["deleted_activities"] == 1
    assert (
        deleted["unlinked_activities"] == 1
    )  # The stage_change activity shared with contact

    # Moving a future-dated open deal to Won sets actual close_date to today
    future_deal = client.post(
        "/api/deals",
        json={
            "name": "Future Close Deal",
            "stage": "Negotiation",
            "value": 12000,
            "close_date": (date.today() + timedelta(days=45)).isoformat(),
        },
    ).json()
    won_moved = client.patch(
        f"/api/deals/{future_deal['id']}/move", json={"stage": "Won", "position": 0}
    ).json()
    assert won_moved["close_date"] == date.today().isoformat()


def test_deal_attribution_and_stage_change_actor(
    client: TestClient,
    auth_headers_for: Callable[[str, str | None], dict[str, str]],
) -> None:
    user_b = auth_headers_for("maya@example.com", "Maya Lin")

    deal = client.post(
        "/api/deals",
        json={"name": "Multi-User Deal", "stage": "New", "value": 25000},
    ).json()
    assert deal["created_by"] == "Alex Chen"
    assert deal["updated_by"] == "Alex Chen"

    moved = client.patch(
        f"/api/deals/{deal['id']}/move",
        json={"stage": "Proposal", "position": 0},
        headers=user_b,
    ).json()
    assert moved["created_by"] == "Alex Chen"
    assert moved["updated_by"] == "Maya Lin"

    detail = client.get(f"/api/deals/{deal['id']}").json()
    stage_act = detail["activities"][0]
    assert stage_act["type"] == "stage_change"
    assert stage_act["created_by"] == "Maya Lin"
    assert stage_act["updated_by"] == "Maya Lin"
