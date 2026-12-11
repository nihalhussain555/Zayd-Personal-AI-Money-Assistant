import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.analytics import router as analytics_router
from app.api.assistant import router as assistant_router
from app.api.auth import router as auth_router
from app.api.budgets import router as budgets_router
from app.api.categories import router as categories_router
from app.api.dashboard import router as dashboard_router
from app.api.health import router as health_router
from app.api.savings import router as savings_router
from app.api.transactions import router as transactions_router
from app.config import get_settings
from app.database.mongo import (
    close_mongo_client,
    ensure_indexes,
    get_mongo_client,
    has_database_override,
)
from app.security.middleware import (
    RateLimitMiddleware,
    RequestContextMiddleware,
    SecurityHeadersMiddleware,
)
from app.utils.observability import configure_logging

configure_logging(get_settings().LOG_LEVEL)
logger = logging.getLogger("zayd.app")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if not has_database_override():
        try:
            # Opening the pool here (not on first request) keeps the cold-start
            # penalty off the first dashboard the user ever loads.
            get_mongo_client().admin.command("ping")
            ensure_indexes()
        except Exception:
            # Stay up if Atlas is transiently unreachable; /api/health reports it.
            logger.exception("MongoDB is not reachable during startup")
    yield
    close_mongo_client()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Zayd – Personal AI Money Assistant API",
        version="1.0.0",
        lifespan=lifespan,
    )

    allowed_origins = [origin.strip().rstrip("/") for origin in settings.FRONTEND_URL.split(",") if origin.strip()]
    if "http://localhost:5173" not in allowed_origins and settings.ENVIRONMENT == "development":
        allowed_origins.append("http://localhost:5173")

    # Starlette wraps the last-added middleware outermost. CORS stays outermost so
    # rate-limit (429) and fallback (500) responses remain readable by the browser;
    # security headers next, then the request context that owns logging and the
    # last-resort error response, with rate limiting closest to the routes.
    app.add_middleware(RateLimitMiddleware)
    app.add_middleware(RequestContextMiddleware)
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
        expose_headers=["X-Request-ID"],
        max_age=600,
    )

    app.include_router(health_router)
    app.include_router(auth_router)
    app.include_router(categories_router)
    app.include_router(analytics_router)
    app.include_router(assistant_router)
    app.include_router(budgets_router)
    app.include_router(savings_router)
    app.include_router(dashboard_router)
    app.include_router(transactions_router)

    @app.get("/")
    async def root():
        return {
            "status": "success",
            "message": "Zayd Personal AI Money Assistant API is running",
            "health": "/api/health",
        }

    return app


app = create_app()
