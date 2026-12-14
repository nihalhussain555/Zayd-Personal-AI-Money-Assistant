from typing import Any

from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.database.mongo import get_database
from app.security.auth import get_current_user
from app.services.analytics_service import dashboard_overview
from app.services.transaction_service import balance_by_payment_method

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/overview")
def overview(
    month: str | None = None,
    user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return dashboard_overview(db, user, month)


@router.get("/balances")
def balances(
    user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    """Per-method money held right now, without the charts the overview carries.

    The transaction and transfer forms need it to warn before an entry would empty a
    pocket, and they live outside the dashboard page.
    """
    return balance_by_payment_method(db, user)
