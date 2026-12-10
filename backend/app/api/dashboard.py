from typing import Any

from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.database.mongo import get_database
from app.security.auth import get_current_user
from app.services.analytics_service import dashboard_overview

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/overview")
def overview(
    month: str | None = None,
    user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return dashboard_overview(db, user, month)
