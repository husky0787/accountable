from __future__ import annotations

from collections.abc import Callable
from datetime import date, timedelta

from fastapi.testclient import TestClient


def test_activities_crud_and_followup_toggle(client: TestClient) -> None:
    contact = client.post("/api/contacts", json={"name": "Grace Lin"}).json()
    deal = client.post(
        "/api/deals",
        json={"name": "Grace Renewal", "contact_id": contact["id"], "value": 18000},
    ).json()

    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    yesterday = (date.today() - timedelta(days=1)).isoformat()

    note = client.post(
        "/api/activities",
        json={
            "type": "note",
            "description": "Initial discovery notes",
            "contact_id": contact["id"],
        },
    )
    assert note.status_code == 201

    call = client.post(
        "/api/activities",
        json={
            "type": "call",
            "description": "Pricing follow-up call",
            "contact_id": contact["id"],
            "deal_id": deal["id"],
            "follow_up_date": yesterday,
        },
    ).json()
    assert call["is_overdue"] is True
    assert call["follow_up_done"] is False

    email = client.post(
        "/api/activities",
        json={
            "type": "email",
            "description": "Sent final order form",
            "deal_id": deal["id"],
            "follow_up_date": tomorrow,
        },
    ).json()
    assert email["is_overdue"] is False

    # Dashboard shows both follow-ups sorted by date ascending
    dash = client.get("/api/dashboard").json()
    assert [f["id"] for f in dash["follow_ups"]] == [call["id"], email["id"]]
    assert dash["follow_ups"][0]["is_overdue"] is True

    # Toggle follow_up_done and update description
    updated = client.put(
        f"/api/activities/{call['id']}",
        json={"description": "Completed pricing call", "follow_up_done": True},
    ).json()
    assert updated["description"] == "Completed pricing call"
    assert updated["follow_up_done"] is True
    assert updated["is_overdue"] is False

    dash_after = client.get("/api/dashboard").json()
    assert [f["id"] for f in dash_after["follow_ups"]] == [email["id"]]

    # Delete email activity removes it from timeline and dashboard
    del_res = client.delete(f"/api/activities/{email['id']}")
    assert del_res.status_code == 200
    assert client.get("/api/dashboard").json()["follow_ups"] == []
    deal_detail = client.get(f"/api/deals/{deal['id']}").json()
    assert all(a["id"] != email["id"] for a in deal_detail["activities"])


def test_activities_security_and_utc_normalization(client: TestClient) -> None:
    contact = client.post("/api/contacts", json={"name": "Mina Park"}).json()
    deal = client.post(
        "/api/deals",
        json={
            "name": "Mina Deal",
            "contact_id": contact["id"],
            "stage": "New",
            "value": 5000,
        },
    ).json()

    # Reject forging stage_change via POST /api/activities
    forged = client.post(
        "/api/activities",
        json={
            "type": "stage_change",
            "description": "Fake move",
            "deal_id": deal["id"],
        },
    )
    assert forged.status_code == 422

    # Reject orphan activity with neither contact_id nor deal_id
    orphan = client.post(
        "/api/activities",
        json={"type": "note", "description": "Unlinked note"},
    )
    assert orphan.status_code == 422

    # Reject editing an automatic stage_change activity
    client.put(f"/api/deals/{deal['id']}", json={"stage": "Qualified"})
    stage_act = client.get(f"/api/deals/{deal['id']}").json()["activities"][0]
    edit_res = client.put(
        f"/api/activities/{stage_act['id']}",
        json={"description": "Tampered stage change"},
    )
    assert edit_res.status_code == 400

    # Timezone-aware occurred_at is converted to UTC before storing
    tz_act = client.post(
        "/api/activities",
        json={
            "type": "call",
            "description": "APAC call",
            "contact_id": contact["id"],
            "occurred_at": "2026-06-15T18:00:00+08:00",
        },
    )
    assert tz_act.status_code == 201
    assert tz_act.json()["occurred_at"] == "2026-06-15T10:00:00"


def test_activity_attribution_on_create_and_followup_toggle(
    client: TestClient,
    auth_headers_for: Callable[[str, str | None], dict[str, str]],
) -> None:
    user_b = auth_headers_for("maya@example.com", "Maya Lin")
    contact = client.post("/api/contacts", json={"name": "Robin Park"}).json()

    created = client.post(
        "/api/activities",
        json={
            "type": "call",
            "description": "Intro call",
            "contact_id": contact["id"],
            "follow_up_date": date.today().isoformat(),
        },
    ).json()
    assert created["created_by"] == "Alex Chen"
    assert created["updated_by"] == "Alex Chen"

    toggled = client.put(
        f"/api/activities/{created['id']}",
        json={"follow_up_done": True},
        headers=user_b,
    ).json()
    assert toggled["created_by"] == "Alex Chen"
    assert toggled["updated_by"] == "Maya Lin"
