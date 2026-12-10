from typing import Any
from uuid import uuid4

from bson import ObjectId
from fastapi import HTTPException, status
from pymongo.database import Database

from app.schemas.savings import SavingsContributionCreate, SavingsGoalCreate, SavingsGoalUpdate
from app.services.audit_service import record_audit_log
from app.utils.money import to_minor_units
from app.utils.timezone import format_in_timezone, utc_now


def _serialize(doc: dict[str, Any], include_contributions: bool = False) -> dict[str, Any]:
    target = int(doc["target_minor"])
    saved = int(doc.get("saved_minor", 0))
    result = {
        "id": str(doc["_id"]),
        "name": doc["name"],
        "target_minor": target,
        "saved_minor": saved,
        "remaining_minor": max(0, target - saved),
        "progress_percent": round(min(100, saved * 100 / target), 2) if target else 0,
        "target_date": doc.get("target_date"),
        "notes": doc.get("notes"),
        "status": "completed" if saved >= target else "active",
        "created_at": doc["created_at"].isoformat(),
        "updated_at": doc["updated_at"].isoformat(),
    }
    if include_contributions:
        result["contributions"] = [
            {
                **contribution,
                "amount_minor": int(contribution["amount_minor"]),
            }
            for contribution in sorted(doc.get("contributions", []), key=lambda item: item["contribution_date"], reverse=True)
        ]
    return result


def list_goals(db: Database, user_id: ObjectId) -> list[dict[str, Any]]:
    docs = db.savings_goals.find({"user_id": user_id}).sort([("target_date", 1), ("created_at", -1)])
    return [_serialize(doc) for doc in docs]


def get_goal(db: Database, user_id: ObjectId, goal_id: str) -> dict[str, Any]:
    if not ObjectId.is_valid(goal_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    doc = db.savings_goals.find_one({"_id": ObjectId(goal_id), "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    return _serialize(doc, include_contributions=True)


def create_goal(db: Database, user_id: ObjectId, req: SavingsGoalCreate) -> dict[str, Any]:
    try:
        target_minor = to_minor_units(req.target_amount)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Invalid savings goal amount.") from exc
    if target_minor <= 0:
        raise HTTPException(status_code=422, detail="Target amount must be at least one paise.")
    now = utc_now()
    doc = {
        "user_id": user_id,
        "name": req.name,
        "target_minor": target_minor,
        "saved_minor": 0,
        "target_date": req.target_date.isoformat() if req.target_date else None,
        "notes": req.notes,
        "contributions": [],
        "created_at": now,
        "updated_at": now,
    }
    inserted = db.savings_goals.insert_one(doc)
    doc["_id"] = inserted.inserted_id
    record_audit_log(db, user_id, "savings_goal.create", "savings_goal", str(inserted.inserted_id))
    return _serialize(doc)


def update_goal(db: Database, user_id: ObjectId, goal_id: str, req: SavingsGoalUpdate) -> dict[str, Any]:
    if not ObjectId.is_valid(goal_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    oid = ObjectId(goal_id)
    current = db.savings_goals.find_one({"_id": oid, "user_id": user_id})
    if not current:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    values = req.model_dump(exclude_unset=True)
    updates: dict[str, Any] = {}
    if "target_amount" in values:
        try:
            updates["target_minor"] = to_minor_units(values.pop("target_amount"))
        except ValueError as exc:
            raise HTTPException(status_code=422, detail="Invalid savings goal amount.") from exc
        if updates["target_minor"] <= 0:
            raise HTTPException(status_code=422, detail="Target amount must be at least one paise.")
    if "target_date" in values:
        value = values["target_date"]
        values["target_date"] = value.isoformat() if value else None
    updates.update(values)
    updates["updated_at"] = utc_now()
    db.savings_goals.update_one({"_id": oid, "user_id": user_id}, {"$set": updates})
    record_audit_log(db, user_id, "savings_goal.update", "savings_goal", goal_id)
    return get_goal(db, user_id, goal_id)


def add_contribution(db: Database, user: dict[str, Any], goal_id: str, req: SavingsContributionCreate) -> dict[str, Any]:
    if not ObjectId.is_valid(goal_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    oid = ObjectId(goal_id)
    if not db.savings_goals.find_one({"_id": oid, "user_id": user["_id"]}):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    try:
        amount_minor = to_minor_units(req.amount)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Invalid contribution amount.") from exc
    if amount_minor <= 0:
        raise HTTPException(status_code=422, detail="Contribution must be at least one paise.")
    contribution_date = req.contribution_date or format_in_timezone(utc_now(), user.get("timezone", "Asia/Kolkata")).date()
    contribution = {
        "id": str(uuid4()),
        "amount_minor": amount_minor,
        "contribution_date": contribution_date.isoformat(),
        "note": req.note,
        "created_at": utc_now().isoformat(),
    }
    result = db.savings_goals.update_one(
        {"_id": oid, "user_id": user["_id"]},
        {"$inc": {"saved_minor": amount_minor}, "$push": {"contributions": contribution}, "$set": {"updated_at": utc_now()}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    record_audit_log(db, user["_id"], "savings_goal.contribution", "savings_goal", goal_id, {"amount_minor": amount_minor})
    return get_goal(db, user["_id"], goal_id)


def delete_goal(db: Database, user_id: ObjectId, goal_id: str) -> dict[str, bool]:
    if not ObjectId.is_valid(goal_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    result = db.savings_goals.delete_one({"_id": ObjectId(goal_id), "user_id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Savings goal not found.")
    record_audit_log(db, user_id, "savings_goal.delete", "savings_goal", goal_id)
    return {"deleted": True}
