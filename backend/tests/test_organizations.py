from __future__ import annotations

from collections.abc import Callable

from fastapi.testclient import TestClient


def test_organization_crud_and_validation(client: TestClient) -> None:
    # Missing name -> 422
    bad = client.post("/api/organizations", json={"industry": "SaaS"})
    assert bad.status_code == 422

    # Unsafe or scheme-less website URL -> 422
    bad_js = client.post(
        "/api/organizations",
        json={"name": "Bad URL Co", "website": "javascript:alert(1)"},
    )
    assert bad_js.status_code == 422
    bad_scheme = client.post(
        "/api/organizations",
        json={"name": "No Scheme Co", "website": "example.com"},
    )
    assert bad_scheme.status_code == 422

    # Unknown ID -> 404
    assert client.get("/api/organizations/9999").status_code == 404
    assert (
        client.put("/api/organizations/9999", json={"name": "Nope"}).status_code == 404
    )
    assert client.delete("/api/organizations/9999").status_code == 404

    # Create
    created = client.post(
        "/api/organizations",
        json={
            "name": "Apex Robotics",
            "website": "https://apex.example.com",
            "industry": "Manufacturing",
            "notes": "Key Midwest account",
        },
    )
    assert created.status_code == 201
    org = created.json()
    assert org["name"] == "Apex Robotics"
    assert org["contacts_count"] == 0
    assert org["deals_count"] == 0

    # Update
    updated = client.put(
        f"/api/organizations/{org['id']}",
        json={"name": "Apex Robotics Inc.", "industry": "Robotics"},
    )
    assert updated.status_code == 200
    assert updated.json()["name"] == "Apex Robotics Inc."
    assert updated.json()["industry"] == "Robotics"


def test_organization_search_sort_and_delete_unlinking(client: TestClient) -> None:
    org_a = client.post(
        "/api/organizations",
        json={"name": "Beta Freight", "industry": "Logistics", "notes": "Cold chain"},
    ).json()
    org_b = client.post(
        "/api/organizations",
        json={
            "name": "Alpha Clinics",
            "industry": "Healthcare",
            "notes": "Regional group",
        },
    ).json()

    # Search by notes
    searched = client.get("/api/organizations", params={"search": "cold chain"}).json()
    assert [o["id"] for o in searched] == [org_a["id"]]

    # Sort ascending / descending
    asc_list = client.get(
        "/api/organizations", params={"sort_by": "name", "sort_dir": "asc"}
    ).json()
    desc_list = client.get(
        "/api/organizations", params={"sort_by": "name", "sort_dir": "desc"}
    ).json()
    assert [o["name"] for o in asc_list] == ["Alpha Clinics", "Beta Freight"]
    assert [o["name"] for o in desc_list] == ["Beta Freight", "Alpha Clinics"]

    # Link contact and deal to org_a
    contact = client.post(
        "/api/contacts",
        json={"name": "Sam Lee", "organization_id": org_a["id"], "status": "qualified"},
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "name": "Fleet Upgrade",
            "organization_id": org_a["id"],
            "contact_id": contact["id"],
            "value": 25000,
        },
    ).json()

    # Detail returns linked records and counts
    detail = client.get(f"/api/organizations/{org_a['id']}").json()
    assert detail["contacts_count"] == 1
    assert detail["deals_count"] == 1
    assert detail["contacts"][0]["id"] == contact["id"]
    assert detail["deals"][0]["id"] == deal["id"]

    # Delete org unlinks contacts & deals rather than deleting them
    deleted = client.delete(f"/api/organizations/{org_a['id']}").json()
    assert deleted["unlinked_contacts"] == 1
    assert deleted["unlinked_deals"] == 1

    contact_after = client.get(f"/api/contacts/{contact['id']}").json()
    deal_after = client.get(f"/api/deals/{deal['id']}").json()
    assert contact_after["organization_id"] is None
    assert deal_after["organization_id"] is None
    assert org_b["id"] in [o["id"] for o in client.get("/api/organizations").json()]


def test_organization_attribution_and_unlink_preserves_updated_by(
    client: TestClient,
    auth_headers_for: Callable[[str, str | None], dict[str, str]],
) -> None:
    user_b = auth_headers_for("maya@example.com", "Maya Lin")

    # Request-supplied attribution fields must be ignored.
    created = client.post(
        "/api/organizations",
        json={
            "name": "Orbital Freight",
            "created_by": "Spoofed User",
            "updated_by": "Spoofed User",
        },
    ).json()
    assert created["created_by"] == "Alex Chen"
    assert created["updated_by"] == "Alex Chen"

    updated = client.put(
        f"/api/organizations/{created['id']}",
        json={
            "industry": "Logistics",
            "created_by": "Spoofed",
            "updated_by": "Spoofed",
        },
        headers=user_b,
    ).json()
    assert updated["created_by"] == "Alex Chen"
    assert updated["updated_by"] == "Maya Lin"

    # Passive unlinking on org delete must not overwrite contact/deal updated_by.
    contact = client.post(
        "/api/contacts",
        json={"name": "Devon Reed", "organization_id": created["id"]},
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "name": "Orbital Rollout",
            "organization_id": created["id"],
            "value": 15000,
        },
    ).json()

    del_res = client.delete(f"/api/organizations/{created['id']}", headers=user_b)
    assert del_res.status_code == 200

    assert (
        client.get(f"/api/contacts/{contact['id']}").json()["updated_by"] == "Alex Chen"
    )
    assert client.get(f"/api/deals/{deal['id']}").json()["updated_by"] == "Alex Chen"
