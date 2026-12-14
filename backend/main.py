from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import Engine

from backend.crm.activities import router as activities_router
from backend.crm.contacts import router as contacts_router
from backend.crm.dashboard import router as dashboard_router
from backend.crm.deals import router as deals_router
from backend.crm.organizations import router as organizations_router
from backend.db import create_db_engine, init_db
from backend.seed import seed_if_empty


def create_app(
    engine: Engine | None = None, *, seed_on_startup: bool = True
) -> FastAPI:
    @asynccontextmanager
    async def lifespan(app: FastAPI):
        db_engine = app.state.engine or create_db_engine()
        app.state.engine = db_engine
        init_db(db_engine)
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

    app.include_router(dashboard_router)
    app.include_router(organizations_router)
    app.include_router(contacts_router)
    app.include_router(deals_router)
    app.include_router(activities_router)

    return app


app = create_app()
