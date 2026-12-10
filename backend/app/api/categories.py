from typing import Any, Literal
from fastapi import APIRouter, Body, Depends, Query
from pymongo.database import Database

from app.database.mongo import get_database
from app.schemas.categories import CategoryCreate, CategoryDelete, CategoryUpdate
from app.security.auth import get_current_user
from app.services.category_service import create_category, delete_category, list_categories, update_category

router = APIRouter(prefix="/api/categories", tags=["Categories"])


@router.get("")
def get_categories(
    kind: Literal["expense", "income"] | None = Query(None, alias="type"),
    user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database),
):
    return list_categories(db, user["_id"], kind)


@router.post("", status_code=201)
def post_category(req: CategoryCreate, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return create_category(db, user["_id"], req.name, req.type, req.icon, req.color)


@router.put("/{category_id}")
def put_category(category_id: str, req: CategoryUpdate, user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return update_category(db, user["_id"], category_id, **req.model_dump(exclude_unset=True))


@router.delete("/{category_id}")
def remove_category(
    category_id: str,
    req: CategoryDelete = Body(default=CategoryDelete()),
    user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database),
):
    return delete_category(db, user["_id"], category_id, req.reassign_to_category_id)
