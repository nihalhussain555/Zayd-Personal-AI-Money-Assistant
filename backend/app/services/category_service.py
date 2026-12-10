from typing import Any
from bson import ObjectId
from fastapi import HTTPException, status
from pymongo.database import Database

from app.utils.timezone import utc_now

DEFAULT_EXPENSE_CATEGORIES = [
    {"name": "Food", "icon": "utensils", "color": "#F97316"},
    {"name": "Transportation", "icon": "bus", "color": "#3B82F6"},
    {"name": "Shopping", "icon": "shopping-bag", "color": "#EC4899"},
    {"name": "Education", "icon": "book-open", "color": "#8B5CF6"},
    {"name": "Entertainment", "icon": "film", "color": "#A855F7"},
    {"name": "Bills", "icon": "receipt", "color": "#EF4444"},
    {"name": "Health", "icon": "heart-pulse", "color": "#10B981"},
    {"name": "Personal Care", "icon": "sparkles", "color": "#14B8A6"},
    {"name": "Travel", "icon": "plane", "color": "#0EA5E9"},
    {"name": "Subscriptions", "icon": "repeat", "color": "#6366F1"},
    {"name": "Groceries", "icon": "shopping-cart", "color": "#22C55E"},
    {"name": "Other", "icon": "shapes", "color": "#64748B"},
]

DEFAULT_INCOME_CATEGORIES = [
    {"name": "Salary", "icon": "briefcase", "color": "#10B981"},
    {"name": "Internship Stipend", "icon": "graduation-cap", "color": "#06B6D4"},
    {"name": "Freelancing", "icon": "laptop", "color": "#3B82F6"},
    {"name": "Pocket Money", "icon": "wallet", "color": "#F59E0B"},
    {"name": "Gifts", "icon": "gift", "color": "#EC4899"},
    {"name": "Refunds", "icon": "rotate-ccw", "color": "#8B5CF6"},
    {"name": "Other Income", "icon": "plus-circle", "color": "#64748B"},
]


def seed_default_categories(db: Database, user_id: ObjectId) -> None:
    """Create default expense and income categories for a new user."""
    now = utc_now()
    docs = []
    for cat in DEFAULT_EXPENSE_CATEGORIES:
        docs.append(
            {
                "user_id": user_id,
                "name": cat["name"],
                "type": "expense",
                "icon": cat["icon"],
                "color": cat["color"],
                "is_default": True,
                "created_at": now,
                "updated_at": now,
            }
        )
    for cat in DEFAULT_INCOME_CATEGORIES:
        docs.append(
            {
                "user_id": user_id,
                "name": cat["name"],
                "type": "income",
                "icon": cat["icon"],
                "color": cat["color"],
                "is_default": True,
                "created_at": now,
                "updated_at": now,
            }
        )
    if docs:
        db.categories.insert_many(docs)


def serialize_category(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]),
        "name": doc["name"],
        "type": doc["type"],
        "icon": doc.get("icon", "shapes"),
        "color": doc.get("color", "#64748B"),
        "is_default": bool(doc.get("is_default", False)),
        "created_at": doc["created_at"].isoformat(),
        "updated_at": doc["updated_at"].isoformat(),
    }


def list_categories(db: Database, user_id: ObjectId, cat_type: str | None = None) -> list[dict[str, Any]]:
    query: dict[str, Any] = {"user_id": user_id}
    if cat_type in ("expense", "income"):
        query["type"] = cat_type
    docs = list(db.categories.find(query).sort([("is_default", -1), ("name", 1)]))
    # Attach transaction count for UI delete protection awareness
    counts_pipeline = [
        {"$match": {"user_id": user_id, "status": {"$ne": "deleted"}}},
        {"$group": {"_id": "$category_id", "count": {"$sum": 1}}},
    ]
    counts = {str(r["_id"]): r["count"] for r in db.transactions.aggregate(counts_pipeline)}
    result = []
    for doc in docs:
        item = serialize_category(doc)
        item["transaction_count"] = counts.get(item["id"], 0)
        result.append(item)
    return result


def create_category(
    db: Database, user_id: ObjectId, name: str, cat_type: str, icon: str, color: str
) -> dict[str, Any]:
    existing = db.categories.find_one(
        {"user_id": user_id, "type": cat_type, "name": {"$regex": f"^{name.strip()}$", "$options": "i"}}
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Category '{name}' already exists for {cat_type}.",
        )
    now = utc_now()
    doc = {
        "user_id": user_id,
        "name": name.strip(),
        "type": cat_type,
        "icon": icon,
        "color": color,
        "is_default": False,
        "created_at": now,
        "updated_at": now,
    }
    res = db.categories.insert_one(doc)
    doc["_id"] = res.inserted_id
    item = serialize_category(doc)
    item["transaction_count"] = 0
    return item


def update_category(
    db: Database,
    user_id: ObjectId,
    category_id: str,
    name: str | None = None,
    icon: str | None = None,
    color: str | None = None,
) -> dict[str, Any]:
    if not ObjectId.is_valid(category_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")
    oid = ObjectId(category_id)
    doc = db.categories.find_one({"_id": oid, "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")

    updates: dict[str, Any] = {"updated_at": utc_now()}
    if name is not None:
        cleaned = name.strip()
        dup = db.categories.find_one(
            {
                "user_id": user_id,
                "type": doc["type"],
                "name": {"$regex": f"^{cleaned}$", "$options": "i"},
                "_id": {"$ne": oid},
            }
        )
        if dup:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Category '{cleaned}' already exists.",
            )
        updates["name"] = cleaned
    if icon is not None:
        updates["icon"] = icon
    if color is not None:
        updates["color"] = color

    db.categories.update_one({"_id": oid, "user_id": user_id}, {"$set": updates})
    updated = db.categories.find_one({"_id": oid, "user_id": user_id})
    tx_count = db.transactions.count_documents({"user_id": user_id, "category_id": oid, "status": {"$ne": "deleted"}})
    item = serialize_category(updated)
    item["transaction_count"] = tx_count
    return item


def delete_category(
    db: Database,
    user_id: ObjectId,
    category_id: str,
    reassign_to_category_id: str | None = None,
    confirm_force: bool = False,
) -> dict[str, Any]:
    if not ObjectId.is_valid(category_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")
    oid = ObjectId(category_id)
    doc = db.categories.find_one({"_id": oid, "user_id": user_id})
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category not found.")

    tx_count = db.transactions.count_documents({"user_id": user_id, "category_id": oid, "status": {"$ne": "deleted"}})
    if tx_count > 0:
        if reassign_to_category_id:
            if not ObjectId.is_valid(reassign_to_category_id):
                raise HTTPException(status_code=400, detail="Invalid reassignment category.")
            target_oid = ObjectId(reassign_to_category_id)
            if target_oid == oid:
                raise HTTPException(status_code=400, detail="Cannot reassign to the same category.")
            target = db.categories.find_one({"_id": target_oid, "user_id": user_id, "type": doc["type"]})
            if not target:
                raise HTTPException(status_code=404, detail="Target category not found for this type.")
            db.transactions.update_many(
                {"user_id": user_id, "category_id": oid},
                {"$set": {"category_id": target_oid, "updated_at": utc_now()}},
            )
            db.budgets.update_many(
                {"user_id": user_id, "category_id": oid},
                {"$set": {"category_id": target_oid, "updated_at": utc_now()}},
            )
        elif not confirm_force:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Category '{doc['name']}' has {tx_count} transactions. Reassign transactions or confirm deletion.",
            )
        else:
            fallback_name = "Other" if doc["type"] == "expense" else "Other Income"
            fallback = db.categories.find_one({"user_id": user_id, "type": doc["type"], "name": fallback_name, "_id": {"$ne": oid}})
            if not fallback:
                fallback = db.categories.find_one({"user_id": user_id, "type": doc["type"], "_id": {"$ne": oid}})
            if not fallback:
                raise HTTPException(status_code=400, detail="Cannot delete the last remaining category of this type.")
            db.transactions.update_many(
                {"user_id": user_id, "category_id": oid},
                {"$set": {"category_id": fallback["_id"], "updated_at": utc_now()}},
            )

    db.categories.delete_one({"_id": oid, "user_id": user_id})
    return {"deleted": True, "reassigned_transactions": tx_count}
