from typing import Any

from fastapi import APIRouter, Depends, status
from pymongo.database import Database

from app.database.mongo import get_database
from app.schemas.savings import SavingsContributionCreate, SavingsGoalCreate, SavingsGoalUpdate
from app.security.auth import get_current_user
from app.services.savings_service import add_contribution, create_goal, delete_goal, get_goal, list_goals, update_goal

router = APIRouter(prefix="/api/savings-goals", tags=["Savings Goals"])


@router.get("")
def get_all(user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return list_goals(db, user["_id"])


@router.post("", status_code=status.HTTP_201_CREATED)
def create(req: SavingsGoalCreate, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return create_goal(db, user["_id"], req)


@router.get("/{goal_id}")
def get_one(goal_id: str, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return get_goal(db, user["_id"], goal_id)


@router.put("/{goal_id}")
def update(goal_id: str, req: SavingsGoalUpdate, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return update_goal(db, user["_id"], goal_id, req)


@router.post("/{goal_id}/contributions", status_code=status.HTTP_201_CREATED)
def contribute(
    goal_id: str, req: SavingsContributionCreate,
    user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database),
):
    return add_contribution(db, user, goal_id, req)


@router.delete("/{goal_id}")
def remove(goal_id: str, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return delete_goal(db, user["_id"], goal_id)
