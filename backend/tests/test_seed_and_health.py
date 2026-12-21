from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from backend.auth import issue_test_token
from backend.db import SAMPLE_DATA_ACTOR, create_db_engine
from backend.main import create_app
from backend.seed import reset_and_seed


def test_health_endpoint_is_public_and_crm_routes_require_auth(
    unauthenticated_client: TestClient,
) -> None:
    response = unauthenticated_client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}

    config = unauthenticated_client.get("/api/auth/config")
    assert config.status_code == 200

    for method, route in (
        ("GET", "/api/dashboard"),
        ("GET", "/api/organizations"),
        ("POST", "/api/organizations"),
        ("GET", "/api/contacts"),
        ("POST", "/api/contacts"),
        ("GET", "/api/deals"),
        ("POST", "/api/deals"),
        ("POST", "/api/activities"),
    ):
        res = unauthenticated_client.request(method, route, json={})
        assert res.status_code == 401, f"Expected 401 for {method} {route}"


def test_startup_seeds_realistic_sample_data(seeded_client: TestClient) -> None:
    orgs = seeded_client.get("/api/organizations").json()
    contacts = seeded_client.get("/api/contacts").json()
    deals = seeded_client.get("/api/deals").json()
    dashboard = seeded_client.get("/api/dashboard").json()

    assert len(orgs) >= 5
    assert len({o["industry"] for o in orgs if o["industry"]}) >= 5
    assert all(
        o["created_by"] == SAMPLE_DATA_ACTOR and o["updated_by"] == SAMPLE_DATA_ACTOR
        for o in orgs
    )

    statuses = {c["status"] for c in contacts}
    assert statuses == {"lead", "qualified", "customer"}
    assert all(
        c["created_by"] == SAMPLE_DATA_ACTOR and c["updated_by"] == SAMPLE_DATA_ACTOR
        for c in contacts
    )

    stages = {d["stage"] for d in deals}
    assert stages == {"New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"}
    assert any(d["is_overdue"] for d in deals)
    assert all(
        d["created_by"] == SAMPLE_DATA_ACTOR and d["updated_by"] == SAMPLE_DATA_ACTOR
        for d in deals
    )

    follow_ups = dashboard["follow_ups"]
    assert any(item["is_overdue"] for item in follow_ups)
    assert any(not item["is_overdue"] for item in follow_ups)
    assert all(
        item["created_by"] == SAMPLE_DATA_ACTOR
        and item["updated_by"] == SAMPLE_DATA_ACTOR
        for item in dashboard["recent_activities"] + follow_ups
    )


def test_restart_preserves_edits_without_duplicating_seed(tmp_path: Path) -> None:
    db_url = f"sqlite:///{(tmp_path / 'persist.db').as_posix()}"
    headers = {
        "Authorization": f"Bearer {issue_test_token('alex@example.com', 'Alex Chen')}"
    }

    engine1 = create_db_engine(db_url)
    app1 = create_app(
        engine=engine1, seed_on_startup=True, dist_dir=tmp_path / "no-dist"
    )
    with TestClient(app1, headers=headers) as c1:
        initial_orgs = c1.get("/api/organizations").json()
        initial_count = len(initial_orgs)
        created = c1.post("/api/organizations", json={"name": "Custom Co"}).json()
        assert created["name"] == "Custom Co"
        assert created["created_by"] == "Alex Chen"
    engine1.dispose()

    # Restart on the same database file
    engine2 = create_db_engine(db_url)
    app2 = create_app(
        engine=engine2, seed_on_startup=True, dist_dir=tmp_path / "no-dist"
    )
    with TestClient(app2, headers=headers) as c2:
        orgs_after = c2.get("/api/organizations").json()
        assert len(orgs_after) == initial_count + 1
        assert any(o["name"] == "Custom Co" for o in orgs_after)

        # Reset restores initial dataset cleanly
        reset_and_seed(engine2)
        orgs_reset = c2.get("/api/organizations").json()
        assert len(orgs_reset) == initial_count
        assert not any(o["name"] == "Custom Co" for o in orgs_reset)
    engine2.dispose()
