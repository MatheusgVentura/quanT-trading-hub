"""FastAPI application factory for the Quant Terminal backend & static SPA host."""

from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from src.api.routes import create_router
from src.dashboard.service import DashboardService
from src.data.cache import DataCacheManager
from src.data.interfaces import IDataProvider
from src.data.yfinance_provider import YFinanceDataProvider

_LOCALHOST_CORS_ORIGINS: list[str] = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]

_DEFAULT_FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


def create_app(
    *,
    data_provider: IDataProvider | None = None,
    frontend_dist: Path | None = None,
) -> FastAPI:
    """Create and configure the Quant Terminal FastAPI application.

    Args:
        data_provider: Optional injected IDataProvider for deterministic offline tests.
        frontend_dist: Optional path to compiled Vite frontend assets.

    Returns:
        Configured FastAPI instance.
    """
    application = FastAPI(
        title="quanT Trading Hub — Terminal API",
        version="0.8.0",
        docs_url="/api/docs",
        redoc_url=None,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=_LOCALHOST_CORS_ORIGINS,
        allow_credentials=False,
        allow_methods=["GET", "POST", "OPTIONS"],
        allow_headers=["Content-Type"],
    )

    def _service_factory(use_cache: bool) -> DashboardService:
        if data_provider is not None:
            return DashboardService(data_provider=data_provider)
        cache_mgr = DataCacheManager() if use_cache else None
        return DashboardService(
            data_provider=YFinanceDataProvider(cache_manager=cache_mgr)
        )

    application.include_router(create_router(_service_factory))

    dist_dir = frontend_dist if frontend_dist is not None else _DEFAULT_FRONTEND_DIST
    index_file = dist_dir / "index.html"
    assets_dir = dist_dir / "assets"

    if index_file.is_file():
        if assets_dir.is_dir():
            application.mount(
                "/assets",
                StaticFiles(directory=str(assets_dir)),
                name="frontend-assets",
            )

        @application.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str) -> FileResponse:
            """Serve compiled Vite SPA for non-API routes."""
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API endpoint not found.")
            candidate = (dist_dir / full_path).resolve()
            if (
                full_path
                and candidate.is_file()
                and dist_dir.resolve() in candidate.parents
            ):
                return FileResponse(candidate)
            return FileResponse(index_file)

    return application


app = create_app()
