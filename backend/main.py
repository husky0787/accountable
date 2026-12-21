from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from sqlalchemy import Engine

import backend.crm as crm_pkg
from backend.auth import router as auth_router
from backend.config import PROJECT_ROOT, load_env_if_allowed
from backend.crm.activities import router as activities_router
from backend.crm.contacts import router as contacts_router
from backend.crm.dashboard import router as dashboard_router
from backend.crm.deals import router as deals_router
from backend.crm.organizations import router as organizations_router
from backend.db import create_db_engine, run_migrations
from backend.seed import seed_if_empty

DEFAULT_DIST_DIR = PROJECT_ROOT / "frontend" / "dist"


def _mount_spa_frontend(app: FastAPI, dist_dir: Path) -> None:
    index_file = dist_dir / "index.html"
    if not dist_dir.is_dir() or not index_file.is_file():
        return
    resolved_root = dist_dir.resolve()

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str) -> FileResponse:
        if full_path:
            candidate = (resolved_root / full_path).resolve()
            if candidate.is_relative_to(resolved_root) and candidate.is_file():
                return FileResponse(candidate)
        return FileResponse(index_file)


def create_app(
    engine: Engine | None = None,
    *,
    seed_on_startup: bool = True,
    dist_dir: Path | None = None,
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        load_env_if_allowed()
        db_engine = app.state.engine or create_db_engine()
        app.state.engine = db_engine
        run_migrations(db_engine)
        if seed_on_startup:
            seed_if_empty(db_engine)
        yield

    app = FastAPI(title="Accountable API", version="0.1.0", lifespan=lifespan)
    app.state.engine = engine

    app.add_middleware(
        CORSMiddleware,
        allow_origins=[
            "http://127.0.0.1:5173",
            "http://localhost:5173",
            "http://127.0.0.1:4173",
            "http://localhost:4173",
        ],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/api/health")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(auth_router)
    app.include_router(dashboard_router)
    app.include_router(organizations_router)
    app.include_router(contacts_router)
    app.include_router(deals_router)
    app.include_router(activities_router)

    extra_routers: tuple[APIRouter, ...] = getattr(crm_pkg, "EXTRA_ROUTERS", ())
    for extra_router in extra_routers:
        app.include_router(extra_router)

    @app.api_route(
        "/api/{path:path}",
        methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"],
        include_in_schema=False,
    )
    def api_not_found(path: str) -> None:
        raise HTTPException(status_code=404, detail=f"Not found: /api/{path}")

    _mount_spa_frontend(app, dist_dir if dist_dir is not None else DEFAULT_DIST_DIR)

    return app


app = create_app()
