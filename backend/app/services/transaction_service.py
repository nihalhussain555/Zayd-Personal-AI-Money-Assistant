from datetime import date
from typing import Any

from bson import ObjectId
from pymongo.errors import DuplicateKeyError
from fastapi import HTTPException
from pymongo.database import Database

from app.schemas.transactions import TransactionCreate, TransactionUpdate
from app.services.audit_service import record_audit_log
from app.utils.money import to_minor_units
from app.utils.timezone import ensure_utc, format_in_timezone, local_day_bounds_utc, parse_user_datetime_to_utc, utc_now


def _owned_category(db: Database, user_id: ObjectId, category_id: str, kind: str) -> ObjectId:
    if not ObjectId.is_valid(category_id):
        raise HTTPException(status_code=400, detail="Invalid category.")
    oid = ObjectId(category_id)
    if not db.categories.find_one({"_id": oid, "user_id": user_id, "type": kind}):
        raise HTTPException(status_code=400, detail="Category not found for this transaction type.")
    return oid


def serialize_transaction(doc: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(doc["_id"]), "type": doc["type"], "amount_minor": int(doc["amount_minor"]),
        "currency": doc["currency"], "description": doc["description"],
        "category_id": str(doc["category_id"]), "transaction_date": ensure_utc(doc["transaction_date"]).isoformat(),
        "payment_method": doc.get("payment_method", "Other"), "notes": doc.get("notes"),
        "tags": doc.get("tags", []), "status": doc.get("status", "confirmed"),
        "source": doc.get("source", "manual"), "created_at": ensure_utc(doc["created_at"]).isoformat(),
        "updated_at": ensure_utc(doc["updated_at"]).isoformat(),
    }


def create_transaction(db: Database, user: dict[str, Any], req: TransactionCreate) -> dict[str, Any]:
    uid = user["_id"]
    try:
        amount_minor = to_minor_units(req.amount)
        when = parse_user_datetime_to_utc(req.transaction_date, user.get("timezone", "Asia/Kolkata"))
    except (ValueError, TypeError) as exc:
        raise HTTPException(status_code=400, detail="Invalid amount or transaction date.") from exc
    if amount_minor <= 0:
        raise HTTPException(status_code=400, detail="Amount must be at least one paise.")
    category_id = _owned_category(db, uid, req.category_id, req.type)
    now = utc_now()
    doc = {
        "user_id": uid, "type": req.type, "amount_minor": amount_minor,
        "currency": user.get("currency", "INR"), "description": req.description,
        "category_id": category_id, "transaction_date": when, "payment_method": req.payment_method,
        "notes": req.notes, "tags": req.tags, "status": req.status, "source": "manual",
        "idempotency_key": req.idempotency_key, "created_at": now, "updated_at": now,
    }
    if req.idempotency_key:
        previous = db.transactions.find_one({"user_id": uid, "idempotency_key": req.idempotency_key})
        if previous:
            return serialize_transaction(previous)
    try:
        result = db.transactions.insert_one(doc)
    except DuplicateKeyError:
        if req.idempotency_key:
            previous = db.transactions.find_one({"user_id": uid, "idempotency_key": req.idempotency_key})
            if previous:
                return serialize_transaction(previous)
        raise
    doc["_id"] = result.inserted_id
    record_audit_log(db, uid, "transaction.create", "transaction", str(result.inserted_id), {"type": req.type})
    return serialize_transaction(doc)


def list_transactions(
    db: Database, user: dict[str, Any], page: int = 1, page_size: int = 25,
    start: str | None = None, end: str | None = None, kind: str | None = None,
    category_id: str | None = None, payment_method: str | None = None, status_filter: str | None = None,
) -> dict[str, Any]:
    uid = user["_id"]
    query: dict[str, Any] = {"user_id": uid, "status": {"$ne": "deleted"}}
    if kind in ("expense", "income"): query["type"] = kind
    if status_filter in ("confirmed", "pending"): query["status"] = status_filter
    if category_id:
        if not ObjectId.is_valid(category_id): raise HTTPException(status_code=400, detail="Invalid category.")
        query["category_id"] = ObjectId(category_id)
    if payment_method: query["payment_method"] = payment_method
    try:
        timezone = user.get("timezone", "Asia/Kolkata")
        if start: query.setdefault("transaction_date", {})["$gte"] = parse_user_datetime_to_utc(f"{start}T00:00:00", timezone)
        if end:
            end_date = date.fromisoformat(end)
            query.setdefault("transaction_date", {})["$lt"] = local_day_bounds_utc(end_date, timezone)[1]
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid date filter.") from exc
    total = db.transactions.count_documents(query)
    docs = db.transactions.find(query).sort("transaction_date", -1).skip((page - 1) * page_size).limit(page_size)
    return {"items": [serialize_transaction(doc) for doc in docs], "page": page, "page_size": page_size, "total": total}


def get_transaction(db: Database, user_id: ObjectId, transaction_id: str) -> dict[str, Any]:
    if not ObjectId.is_valid(transaction_id): raise HTTPException(status_code=404, detail="Transaction not found.")
    doc = db.transactions.find_one({"_id": ObjectId(transaction_id), "user_id": user_id, "status": {"$ne": "deleted"}})
    if not doc: raise HTTPException(status_code=404, detail="Transaction not found.")
    return serialize_transaction(doc)


def update_transaction(db: Database, user: dict[str, Any], transaction_id: str, req: TransactionUpdate) -> dict[str, Any]:
    if not ObjectId.is_valid(transaction_id): raise HTTPException(status_code=404, detail="Transaction not found.")
    oid, uid = ObjectId(transaction_id), user["_id"]
    current = db.transactions.find_one({"_id": oid, "user_id": uid, "status": {"$ne": "deleted"}})
    if not current: raise HTTPException(status_code=404, detail="Transaction not found.")
    values = req.model_dump(exclude_unset=True)
    kind = values.get("type", current["type"])
    updates: dict[str, Any] = {}
    if "amount" in values:
        try: updates["amount_minor"] = to_minor_units(values.pop("amount"))
        except ValueError as exc: raise HTTPException(status_code=400, detail="Invalid amount.") from exc
        if updates["amount_minor"] <= 0: raise HTTPException(status_code=400, detail="Amount must be at least one paise.")
    if "category_id" in values or "type" in values:
        updates["category_id"] = _owned_category(db, uid, values.pop("category_id", str(current["category_id"])), kind)
    if "transaction_date" in values:
        try: values["transaction_date"] = parse_user_datetime_to_utc(values["transaction_date"], user.get("timezone", "Asia/Kolkata"))
        except ValueError as exc: raise HTTPException(status_code=400, detail="Invalid transaction date.") from exc
    updates.update(values)
    updates["updated_at"] = utc_now()
    db.transactions.update_one({"_id": oid, "user_id": uid}, {"$set": updates})
    record_audit_log(db, uid, "transaction.update", "transaction", transaction_id)
    return get_transaction(db, uid, transaction_id)


def delete_transaction(db: Database, user: dict[str, Any], transaction_id: str) -> dict[str, bool]:
    if not ObjectId.is_valid(transaction_id): raise HTTPException(status_code=404, detail="Transaction not found.")
    oid, uid = ObjectId(transaction_id), user["_id"]
    result = db.transactions.update_one(
        {"_id": oid, "user_id": uid, "status": {"$ne": "deleted"}},
        {"$set": {"status": "deleted", "updated_at": utc_now()}},
    )
    if result.matched_count == 0: raise HTTPException(status_code=404, detail="Transaction not found.")
    record_audit_log(db, uid, "transaction.delete", "transaction", transaction_id)
    return {"deleted": True}


def daily_summary(db: Database, user: dict[str, Any], target: date) -> dict[str, Any]:
    start, end = local_day_bounds_utc(target, user.get("timezone", "Asia/Kolkata"))
    match = {"user_id": user["_id"], "status": "confirmed", "transaction_date": {"$gte": start, "$lt": end}}
    rows = db.transactions.aggregate([
        {"$match": match},
        {"$group": {"_id": "$type", "total_minor": {"$sum": "$amount_minor"}, "count": {"$sum": 1}}},
    ])
    totals = {row["_id"]: {"total": int(row["total_minor"]), "count": int(row["count"])} for row in rows}
    income = totals.get("income", {}).get("total", 0)
    expenses = totals.get("expense", {}).get("total", 0)
    cumulative = db.transactions.aggregate([
        {"$match": {"user_id": user["_id"], "status": "confirmed", "transaction_date": {"$lt": end}}},
        {"$group": {"_id": "$type", "total_minor": {"$sum": "$amount_minor"}}},
    ])
    accumulated = {row["_id"]: int(row["total_minor"]) for row in cumulative}
    closing = int(user.get("opening_balance_minor", 0)) + accumulated.get("income", 0) - accumulated.get("expense", 0)
    return {"date": target.isoformat(), "income_minor": income, "expenses_minor": expenses,
            "net_minor": income - expenses, "closing_balance_minor": closing,
            "transaction_count": sum(value["count"] for value in totals.values())}


PAYMENT_METHODS = ("Cash", "UPI", "Debit Card", "Credit Card", "Bank Transfer", "Other")
# Method names arrive from user data, so the canonical order lives in one lookup.
_METHOD_ORDER = {name: index for index, name in enumerate(PAYMENT_METHODS)}


def _method_sort_key(name: str) -> tuple[int, str]:
    return (_METHOD_ORDER.get(name, len(PAYMENT_METHODS)), name)


def opening_balance_allocation(user: dict[str, Any]) -> list[dict[str, Any]]:
    """Where the opening balance was kept, as payment-method rows in paise.

    Accounts predating the split, or with nothing assigned, keep the whole opening
    balance in Cash so the per-method balances always total the account balance.
    """
    opening = int(user.get("opening_balance_minor") or 0)
    stored = user.get("opening_balance_allocation")
    allocation: dict[str, int] = {}
    if isinstance(stored, dict):
        for name, value in stored.items():
            try:
                amount = int(value)
            except (TypeError, ValueError):
                continue
            if amount:
                allocation[str(name)] = amount
    if not allocation:
        allocation = {"Cash": opening}
    return [
        {"payment_method": name, "amount_minor": allocation[name]}
        for name in sorted(allocation, key=_method_sort_key)
    ]


def balance_by_payment_method(db: Database, user: dict[str, Any]) -> dict[str, Any]:
    """Money still held in each payment method: its opening share plus confirmed flow.

    Bounded exactly like daily_summary and carrying the whole opening balance, so the
    method balances add up to the closing balance the dashboard shows.
    """
    timezone = user.get("timezone", "Asia/Kolkata")
    _, end_of_today = local_day_bounds_utc(format_in_timezone(utc_now(), timezone).date(), timezone)
    rows = db.transactions.aggregate([
        {"$match": {
            "user_id": user["_id"],
            "status": "confirmed",
            "transaction_date": {"$lt": end_of_today},
        }},
        {"$group": {
            "_id": {"payment_method": "$payment_method", "type": "$type"},
            "total_minor": {"$sum": "$amount_minor"},
            "count": {"$sum": 1},
        }},
    ])
    flows: dict[str, dict[str, int]] = {}
    for row in rows:
        name = row["_id"].get("payment_method") or "Other"  # entries predating payment methods
        entry = flows.setdefault(name, {"income_minor": 0, "expenses_minor": 0, "transaction_count": 0})
        entry["income_minor" if row["_id"].get("type") == "income" else "expenses_minor"] += int(row["total_minor"])
        entry["transaction_count"] += int(row["count"])
    openings = {item["payment_method"]: item["amount_minor"] for item in opening_balance_allocation(user)}
    methods = []
    for name in sorted({*flows, *openings}, key=_method_sort_key):
        entry = {"payment_method": name, "opening_minor": openings.get(name, 0), **flows.get(name, {
            "income_minor": 0, "expenses_minor": 0, "transaction_count": 0,
        })}
        entry["net_minor"] = entry["income_minor"] - entry["expenses_minor"]
        entry["balance_minor"] = entry["opening_minor"] + entry["net_minor"]
        if entry["balance_minor"] or entry["transaction_count"]:
            methods.append(entry)
    opening = int(user.get("opening_balance_minor") or 0)
    net_flow = sum(entry["net_minor"] for entry in methods)
    allocated = sum(entry["opening_minor"] for entry in methods)
    return {
        "opening_balance_minor": opening,
        "opening_allocated_minor": allocated,
        "opening_unallocated_minor": opening - allocated,
        "net_flow_minor": net_flow,
        "total_minor": opening + net_flow,
        "methods": methods,
    }
