from __future__ import annotations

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
        json={"type": "note", "description": "Initial discovery notes", "contact_id": contact["id"]},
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
