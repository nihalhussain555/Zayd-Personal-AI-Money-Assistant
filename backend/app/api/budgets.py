from typing import Any

from fastapi import APIRouter, Depends, status
from pymongo.database import Database

from app.database.mongo import get_database
from app.schemas.budgets import BudgetCreate, BudgetUpdate
from app.security.auth import get_current_user
from app.services.budget_service import create_budget, delete_budget, get_budget, list_budgets, update_budget

router = APIRouter(prefix="/api/budgets", tags=["Budgets"])


@router.get("")
def get_all(user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return list_budgets(db, user)


@router.post("", status_code=status.HTTP_201_CREATED)
def create(req: BudgetCreate, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return create_budget(db, user, req)


@router.get("/{budget_id}")
def get_one(budget_id: str, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return get_budget(db, user, budget_id)


@router.put("/{budget_id}")
def update(budget_id: str, req: BudgetUpdate, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return update_budget(db, user, budget_id, req)


@router.delete("/{budget_id}")
def remove(budget_id: str, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return delete_budget(db, user, budget_id)
