from __future__ import annotations

from fastapi.testclient import TestClient


def test_search_requires_authentication(unauthenticated_client: TestClient) -> None:
    assert (
        unauthenticated_client.get("/api/search", params={"q": "a"}).status_code == 401
    )


def test_search_matches_names_only_case_insensitively_across_entities(
    client: TestClient,
) -> None:
    org = client.post(
        "/api/organizations",
        json={
            "name": "Aurora Freight",
            "industry": "UniqueIndustryKeyword",
            "notes": "UniqueNoteKeyword",
        },
    ).json()
    contact = client.post(
        "/api/contacts",
        json={
            "name": "Aurora Lin",
            "email": "uniqueemailkeyword@example.com",
            "organization_id": org["id"],
            "status": "qualified",
        },
    ).json()
    deal = client.post(
        "/api/deals",
        json={
            "name": "AURORA Annual Expansion",
            "organization_id": org["id"],
            "contact_id": contact["id"],
            "stage": "Proposal",
            "value": 42000,
        },
    ).json()

    # Mixed-case name fragment hits all three entities
    res = client.get("/api/search", params={"q": "aUrOrA"}).json()
    assert res["organizations"] == [
        {"id": org["id"], "name": "Aurora Freight", "industry": "UniqueIndustryKeyword"}
    ]
    assert res["contacts"] == [
        {
            "id": contact["id"],
            "name": "Aurora Lin",
            "organization_name": "Aurora Freight",
            "status": "qualified",
        }
    ]
    assert res["deals"] == [
        {
            "id": deal["id"],
            "name": "AURORA Annual Expansion",
            "organization_name": "Aurora Freight",
            "stage": "Proposal",
            "value": 42000.0,
        }
    ]

    # Non-name fields (industry, notes, email) are not searched
    for non_name_term in (
        "UniqueIndustryKeyword",
        "UniqueNoteKeyword",
        "uniqueemailkeyword",
    ):
        empty = client.get("/api/search", params={"q": non_name_term}).json()
        assert empty == {"organizations": [], "contacts": [], "deals": []}


def test_search_blank_wildcards_unicode_sorting_and_group_cap(
    client: TestClient,
) -> None:
    assert client.get("/api/search", params={"q": ""}).json() == {
        "organizations": [],
        "contacts": [],
        "deals": [],
    }
    assert client.get("/api/search", params={"q": "   "}).json() == {
        "organizations": [],
        "contacts": [],
        "deals": [],
    }

    # Wildcards % and _ must match literally
    client.post("/api/organizations", json={"name": "100% Solar"})
    client.post("/api/organizations", json={"name": "alpha_wave"})
    client.post("/api/organizations", json={"name": "Café Éclair"})
    client.post("/api/organizations", json={"name": "Plain Name"})

    pct = client.get("/api/search", params={"q": "%"}).json()
    assert [o["name"] for o in pct["organizations"]] == ["100% Solar"]

    underscore = client.get("/api/search", params={"q": "_"}).json()
    assert [o["name"] for o in underscore["organizations"]] == ["alpha_wave"]

    unicode_hit = client.get("/api/search", params={"q": "éclair"}).json()
    assert [o["name"] for o in unicode_hit["organizations"]] == ["Café Éclair"]

    # Group cap of 5 sorted A-Z case-insensitively
    for label in (
        "zeta hub",
        "Beta Hub",
        "alpha hub",
        "Delta Hub",
        "gamma hub",
        "Epsilon Hub",
    ):
        client.post("/api/organizations", json={"name": label})

    capped = client.get("/api/search", params={"q": "hub"}).json()
    assert [o["name"] for o in capped["organizations"]] == [
        "alpha hub",
        "Beta Hub",
        "Delta Hub",
        "Epsilon Hub",
        "gamma hub",
    ]
