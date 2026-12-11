from datetime import date
from typing import Any

from bson import ObjectId
from fastapi import HTTPException, status
from pymongo.database import Database

from app.schemas.budgets import BudgetCreate, BudgetUpdate
from app.services.audit_service import record_audit_log
from app.utils.money import to_minor_units
from app.utils.timezone import get_zoneinfo, local_month_bounds_utc, local_week_bounds_utc, utc_now


def _period_bounds(period: str, anchor: date, timezone: str):
    if period == "weekly":
        return local_week_bounds_utc(anchor, timezone)
    return local_month_bounds_utc(anchor.year, anchor.month, timezone)


def _owned_expense_category(db: Database, user_id: ObjectId, category_id: str | None) -> ObjectId | None:
    if category_id is None:
        return None
    if not ObjectId.is_valid(category_id):
        raise HTTPException(status_code=400, detail="Invalid category.")
    category_oid = ObjectId(category_id)
    if not db.categories.find_one({"_id": category_oid, "user_id": user_id, "type": "expense"}):
        raise HTTPException(status_code=400, detail="Expense category not found.")
    return category_oid


def _category_spend(db: Database, user: dict[str, Any], start, end) -> dict[Any, int]:
    """Expense totals per category for one period window, in a single query."""
    rows = db.transactions.aggregate([
        {"$match": {
            "user_id": user["_id"],
            "type": "expense",
            "status": "confirmed",
            "transaction_date": {"$gte": start, "$lt": end},
        }},
        {"$group": {"_id": "$category_id", "spent_minor": {"$sum": "$amount_minor"}}},
    ])
    return {row["_id"]: int(row["spent_minor"]) for row in rows}


def _build(user: dict[str, Any], doc: dict[str, Any], spent: int, category: dict[str, Any] | None) -> dict[str, Any]:
    timezone = user.get("timezone", "Asia/Kolkata")
    today = utc_now().astimezone(get_zoneinfo(timezone)).date()
    start, end = _period_bounds(doc["period"], today, timezone)
    limit = int(doc["amount_minor"])
    percent = round(spent * 100 / limit, 2) if limit else 0
    warning = "exceeded" if percent >= 100 else "critical" if percent >= 90 else "watch" if percent >= 75 else "healthy"
    return {
        "id": str(doc["_id"]),
        "name": doc["name"],
        "amount_minor": limit,
        "period": doc["period"],
        "category_id": str(doc["category_id"]) if doc.get("category_id") else None,
        "category_name": category["name"] if category else None,
        "start_date": today.isoformat(),
        "period_start": start.isoformat(),
        "period_end": end.isoformat(),
        "spent_minor": spent,
        "remaining_minor": max(0, limit - spent),
        "over_minor": max(0, spent - limit),
        "percent_used": percent,
        "warning_state": warning,
        "created_at": doc["created_at"].isoformat(),
        "updated_at": doc["updated_at"].isoformat(),
    }


def _serialize(db: Database, user: dict[str, Any], doc: dict[str, Any]) -> dict[str, Any]:
    timezone = user.get("timezone", "Asia/Kolkata")
    today = utc_now().astimezone(get_zoneinfo(timezone)).date()
    start, end = _period_bounds(doc["period"], today, timezone)
    spend = _category_spend(db, user, start, end)
    category_id = doc.get("category_id")
    spent = spend.get(category_id, 0) if category_id else sum(spend.values())
    category = db.categories.find_one({"_id": category_id, "user_id": user["_id"]}) if category_id else None
    return _build(user, doc, spent, category)


def list_budgets(db: Database, user: dict[str, Any]) -> list[dict[str, Any]]:
    """All budgets for the user with two spend aggregates instead of one per budget."""
    docs = list(db.budgets.find({"user_id": user["_id"]}).sort([("period", 1), ("name", 1)]))
    if not docs:
        return []
    timezone = user.get("timezone", "Asia/Kolkata")
    today = utc_now().astimezone(get_zoneinfo(timezone)).date()
    spend_by_period: dict[str, dict[Any, int]] = {}
    for period in {doc["period"] for doc in docs}:
        spend_by_period[period] = _category_spend(db, user, *_period_bounds(period, today, timezone))
    categories = {
        row["_id"]: row
        for row in db.categories.find({"user_id": user["_id"]}, {"name": 1})
    }
    result = []
    for doc in docs:
        spend = spend_by_period.get(doc["period"], {})
        category_id = doc.get("category_id")
        spent = spend.get(category_id, 0) if category_id else sum(spend.values())
        result.append(_build(user, doc, spent, categories.get(category_id) if category_id else None))
    return result


def get_budget(db: Database, user: dict[str, Any], budget_id: str) -> dict[str, Any]:
    if not ObjectId.is_valid(budget_id):
        raise HTTPException(status_code=404, detail="Budget not found.")
    doc = db.budgets.find_one({"_id": ObjectId(budget_id), "user_id": user["_id"]})
    if not doc:
        raise HTTPException(status_code=404, detail="Budget not found.")
    return _serialize(db, user, doc)


def create_budget(db: Database, user: dict[str, Any], req: BudgetCreate) -> dict[str, Any]:
    category_id = _owned_expense_category(db, user["_id"], req.category_id)
    name = req.name or (db.categories.find_one({"_id": category_id, "user_id": user["_id"]}) or {}).get("name")
    if not name:
        raise HTTPException(status_code=422, detail="A name is required for a budget without a category.")
    duplicate_query: dict[str, Any] = {"user_id": user["_id"], "period": req.period, "category_id": category_id}
    if category_id is None:
        duplicate_query["name"] = name
    if db.budgets.find_one(duplicate_query):
        raise HTTPException(status_code=409, detail="A budget already exists for this period and category.")
    try:
        limit_minor = to_minor_units(req.amount)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Invalid budget amount.") from exc
    if limit_minor <= 0:
        raise HTTPException(status_code=422, detail="Budget amount must be at least one paise.")
    now = utc_now()
    doc = {
        "user_id": user["_id"],
        "name": name,
        "amount_minor": limit_minor,
        "period": req.period,
        "category_id": category_id,
        "start_date": req.start_date.isoformat() if req.start_date else None,
        "created_at": now,
        "updated_at": now,
    }
    inserted = db.budgets.insert_one(doc)
    doc["_id"] = inserted.inserted_id
    record_audit_log(db, user["_id"], "budget.create", "budget", str(inserted.inserted_id))
    return _serialize(db, user, doc)


def update_budget(db: Database, user: dict[str, Any], budget_id: str, req: BudgetUpdate) -> dict[str, Any]:
    if not ObjectId.is_valid(budget_id):
        raise HTTPException(status_code=404, detail="Budget not found.")
    oid = ObjectId(budget_id)
    current = db.budgets.find_one({"_id": oid, "user_id": user["_id"]})
    if not current:
        raise HTTPException(status_code=404, detail="Budget not found.")
    values = req.model_dump(exclude_unset=True)
    updates: dict[str, Any] = {}
    if "amount" in values:
        try:
            updates["amount_minor"] = to_minor_units(values.pop("amount"))
        except ValueError as exc:
            raise HTTPException(status_code=422, detail="Invalid budget amount.") from exc
        if updates["amount_minor"] <= 0:
            raise HTTPException(status_code=422, detail="Budget amount must be at least one paise.")
    if "category_id" in values:
        updates["category_id"] = _owned_expense_category(db, user["_id"], values.pop("category_id"))
    if "start_date" in values and values["start_date"]:
        values["start_date"] = values["start_date"].isoformat()
    updates.update(values)
    if "name" in updates and not updates["name"]:
        raise HTTPException(status_code=422, detail="Budget name cannot be blank.")
    query = {
        "user_id": user["_id"],
        "period": updates.get("period", current["period"]),
        "category_id": updates.get("category_id", current.get("category_id")),
    }
    if query["category_id"] is None:
        query["name"] = updates.get("name", current["name"])
    duplicate = db.budgets.find_one({**query, "_id": {"$ne": oid}})
    if duplicate:
        raise HTTPException(status_code=409, detail="A budget already exists for this period and category.")
    updates["updated_at"] = utc_now()
    db.budgets.update_one({"_id": oid, "user_id": user["_id"]}, {"$set": updates})
    record_audit_log(db, user["_id"], "budget.update", "budget", budget_id)
    return get_budget(db, user, budget_id)


def delete_budget(db: Database, user: dict[str, Any], budget_id: str) -> dict[str, bool]:
    if not ObjectId.is_valid(budget_id):
        raise HTTPException(status_code=404, detail="Budget not found.")
    result = db.budgets.delete_one({"_id": ObjectId(budget_id), "user_id": user["_id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Budget not found.")
    record_audit_log(db, user["_id"], "budget.delete", "budget", budget_id)
    return {"deleted": True}
