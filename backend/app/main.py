from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.auth import router as auth_router
from app.api.budgets import router as budgets_router
from app.api.categories import router as categories_router
from app.api.analytics import router as analytics_router
from app.api.assistant import router as assistant_router
from app.api.dashboard import router as dashboard_router
from app.api.health import router as health_router
from app.api.savings import router as savings_router
from app.api.transactions import router as transactions_router
from app.config import get_settings
from app.database.mongo import ensure_indexes
from app.security.middleware import RateLimitMiddleware, SecurityHeadersMiddleware


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        ensure_indexes()
    except Exception:
        # Allow app startup even if Atlas is transiently unreachable at boot
        pass
    yield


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

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )
    app.add_middleware(SecurityHeadersMiddleware)
    app.add_middleware(RateLimitMiddleware)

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
            "docs": "/docs",
            "health": "/api/health"
        }

    return app


app = create_app()
