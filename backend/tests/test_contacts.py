from __future__ import annotations

from collections.abc import Callable
from datetime import datetime, timedelta

from fastapi.testclient import TestClient


def test_contact_crud_status_filter_search_and_sort(client: TestClient) -> None:
    # Invalid status -> 422
    bad = client.post(
        "/api/contacts", json={"name": "Invalid Status", "status": "prospect"}
    )
    assert bad.status_code == 422

    org = client.post("/api/organizations", json={"name": "Harbor Tech"}).json()

    c1 = client.post(
        "/api/contacts",
        json={
            "name": "Zara Moss",
            "email": "zara@harbor.example.com",
            "organization_id": org["id"],
            "status": "lead",
        },
    ).json()
    c2 = client.post(
        "/api/contacts",
        json={
            "name": "Aaron Chen",
            "email": "aaron@harbor.example.com",
            "organization_id": org["id"],
            "status": "qualified",
        },
    ).json()
    c3 = client.post(
        "/api/contacts",
        json={
            "name": "Maya Brooks",
            "email": "maya@harbor.example.com",
            "organization_id": org["id"],
            "status": "customer",
        },
    ).json()

    assert len(client.get("/api/contacts", params={"status": "lead"}).json()) == 1
    assert (
        client.get("/api/contacts", params={"status": "qualified"}).json()[0]["id"]
        == c2["id"]
    )
    assert (
        client.get("/api/contacts", params={"status": "customer"}).json()[0]["id"]
        == c3["id"]
    )

    # Combined search + status + sort
    combo = client.get(
        "/api/contacts",
        params={
            "search": "Harbor",
            "status": "lead",
            "sort_by": "name",
            "sort_dir": "asc",
        },
    ).json()
    assert [c["id"] for c in combo] == [c1["id"]]

    # Update contact
    updated = client.put(
        f"/api/contacts/{c1['id']}",
        json={"status": "customer", "job_title": "VP Sales"},
    ).json()
    assert updated["status"] == "customer"
    assert updated["job_title"] == "VP Sales"


def test_contact_detail_timeline_and_delete_cleanup(client: TestClient) -> None:
    org = client.post("/api/organizations", json={"name": "Cedar Corp"}).json()
    contact = client.post(
        "/api/contacts",
        json={
            "name": "Liam Vance",
            "organization_id": org["id"],
            "status": "qualified",
        },
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "name": "Cedar Expansion",
            "organization_id": org["id"],
            "contact_id": contact["id"],
            "value": 30000,
        },
    ).json()

    older = (datetime.now() - timedelta(days=2)).isoformat()
    newer = (datetime.now() - timedelta(hours=1)).isoformat()

    sole_act = client.post(
        "/api/activities",
        json={
            "type": "note",
            "description": "Sole contact note",
            "contact_id": contact["id"],
            "occurred_at": older,
        },
    ).json()
    shared_act = client.post(
        "/api/activities",
        json={
            "type": "call",
            "description": "Shared deal call",
            "contact_id": contact["id"],
            "deal_id": deal["id"],
            "occurred_at": newer,
        },
    ).json()

    detail = client.get(f"/api/contacts/{contact['id']}").json()
    assert detail["organization"]["id"] == org["id"]
    assert len(detail["deals"]) == 1
    # Activities ordered newest-first
    assert [a["id"] for a in detail["activities"]] == [shared_act["id"], sole_act["id"]]

    # Delete contact: unlinks deal, deletes sole activity, unlinks shared activity
    deleted = client.delete(f"/api/contacts/{contact['id']}").json()
    assert deleted["unlinked_deals"] == 1
    assert deleted["deleted_activities"] == 1
    assert deleted["unlinked_activities"] == 1

    deal_after = client.get(f"/api/deals/{deal['id']}").json()
    assert deal_after["contact_id"] is None
    assert len(deal_after["activities"]) == 1
    assert deal_after["activities"][0]["id"] == shared_act["id"]
    assert deal_after["activities"][0]["contact_id"] is None


def test_contact_attribution_and_delete_preserves_related_updated_by(
    client: TestClient,
    auth_headers_for: Callable[[str, str | None], dict[str, str]],
) -> None:
    user_b = auth_headers_for("maya@example.com", "Maya Lin")

    contact = client.post(
        "/api/contacts",
        json={"name": "Jordan Hayes", "created_by": "Fake", "updated_by": "Fake"},
    ).json()
    assert contact["created_by"] == "Alex Chen"
    assert contact["updated_by"] == "Alex Chen"

    updated = client.put(
        f"/api/contacts/{contact['id']}",
        json={"job_title": "COO"},
        headers=user_b,
    ).json()
    assert updated["created_by"] == "Alex Chen"
    assert updated["updated_by"] == "Maya Lin"

    deal = client.post(
        "/api/deals",
        json={"name": "Hayes Deal", "contact_id": contact["id"], "value": 9000},
    ).json()
    shared = client.post(
        "/api/activities",
        json={
            "type": "note",
            "description": "Shared note",
            "contact_id": contact["id"],
            "deal_id": deal["id"],
        },
    ).json()
    assert shared["created_by"] == "Alex Chen"

    client.delete(f"/api/contacts/{contact['id']}", headers=user_b)
    deal_after = client.get(f"/api/deals/{deal['id']}").json()
    assert deal_after["updated_by"] == "Alex Chen"
    assert deal_after["activities"][0]["updated_by"] == "Alex Chen"
