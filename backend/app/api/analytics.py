from typing import Any

from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.database.mongo import get_database
from app.security.auth import get_current_user
from app.services.analytics_service import analytics_summary

router = APIRouter(prefix="/api/analytics", tags=["Analytics"])


@router.get("/summary")
def summary(
    start: str | None = None,
    end: str | None = None,
    user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return analytics_summary(db, user, start, end)
