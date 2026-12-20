from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from backend.db import create_db_engine
from backend.main import create_app


def test_spa_serving_assets_fallback_and_api_404(tmp_path: Path) -> None:
    dist_dir = tmp_path / "dist"
    assets_dir = dist_dir / "assets"
    assets_dir.mkdir(parents=True)
    (dist_dir / "index.html").write_text(
        "<!doctype html><html><body><div id='root'>SPA</div></body></html>",
        encoding="utf-8",
    )
    (assets_dir / "app.js").write_text("console.log('ok');", encoding="utf-8")

    db_file = tmp_path / "spa.db"
    engine = create_db_engine(f"sqlite:///{db_file.as_posix()}")
    app = create_app(engine=engine, seed_on_startup=False, dist_dir=dist_dir)

    try:
        with TestClient(app) as client:
            root_resp = client.get("/")
            assert root_resp.status_code == 200
            assert "text/html" in root_resp.headers["content-type"]
            assert "<div id='root'>SPA</div>" in root_resp.text

            deep_resp = client.get("/deals/42")
            assert deep_resp.status_code == 200
            assert "<div id='root'>SPA</div>" in deep_resp.text

            asset_resp = client.get("/assets/app.js")
            assert asset_resp.status_code == 200
            assert "console.log('ok');" in asset_resp.text

            health_resp = client.get("/api/health")
            assert health_resp.status_code == 200
            assert health_resp.json() == {"status": "ok"}

            missing_api = client.get("/api/does-not-exist")
            assert missing_api.status_code == 404
            assert "application/json" in missing_api.headers["content-type"]
            assert "Not found" in missing_api.json()["detail"]
    finally:
        engine.dispose()
