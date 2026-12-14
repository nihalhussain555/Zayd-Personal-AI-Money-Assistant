from datetime import date
from typing import Any, Literal
from fastapi import APIRouter, Depends, Query
from pymongo.database import Database

from app.database.mongo import get_database
from app.schemas.transactions import TransactionCreate, TransactionUpdate
from app.security.auth import get_current_user
from app.services.transaction_service import (
    create_transaction, daily_summary, delete_transaction, get_transaction,
    list_transactions, update_transaction,
)

router = APIRouter(prefix="/api", tags=["Transactions"])


@router.post("/transactions", status_code=201)
def create(req: TransactionCreate, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return create_transaction(db, user, req)


@router.get("/transactions")
def list_all(
    page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
    start: str | None = None, end: str | None = None, kind: Literal["expense", "income", "transfer"] | None = None,
    category_id: str | None = None, payment_method: str | None = None,
    status_filter: Literal["confirmed", "pending"] | None = Query(None, alias="status"),
    user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database),
):
    return list_transactions(db, user, page, page_size, start, end, kind, category_id, payment_method, status_filter)


@router.get("/transactions/{transaction_id}")
def get_one(transaction_id: str, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return get_transaction(db, user["_id"], transaction_id)


@router.put("/transactions/{transaction_id}")
def update(transaction_id: str, req: TransactionUpdate, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return update_transaction(db, user, transaction_id, req)


@router.delete("/transactions/{transaction_id}")
def delete(transaction_id: str, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return delete_transaction(db, user, transaction_id)


@router.get("/dashboard/daily")
def day_summary(
    day: date = Query(default_factory=date.today),
    user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database),
):
    return daily_summary(db, user, day)
