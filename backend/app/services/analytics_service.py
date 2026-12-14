from datetime import date, timedelta
from typing import Any

from bson import ObjectId
from fastapi import HTTPException
from pymongo.database import Database

from app.services.budget_service import list_budgets
from app.services.transaction_service import balance_by_payment_method, daily_summary, serialize_transaction
from app.utils.money import calculate_savings_rate
from app.utils.timezone import local_day_bounds_utc, format_in_timezone, utc_now

# Only the fields the aggregations below read. Keeps the cursor small on Atlas.
_DOC_PROJECTION = {"type": 1, "amount_minor": 1, "transaction_date": 1, "category_id": 1}


def _parse_range(start: str | None, end: str | None, timezone: str) -> tuple[date, date]:
    today = format_in_timezone(utc_now(), timezone).date()
    try:
        start_date = date.fromisoformat(start) if start else today.replace(day=1)
        end_date = date.fromisoformat(end) if end else today
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid analytics date range.") from exc
    if end_date < start_date:
        raise HTTPException(status_code=400, detail="End date must be on or after start date.")
    if (end_date - start_date).days > 3660:
        raise HTTPException(status_code=400, detail="Analytics range cannot exceed 10 years.")
    return start_date, end_date


def _fetch_docs(db: Database, user: dict[str, Any], start: date, end: date) -> list[dict[str, Any]]:
    """Confirmed transactions for a local calendar range, oldest first."""
    return list(db.transactions.find(
        {
            "user_id": user["_id"],
            "status": "confirmed",
            "transaction_date": {
                "$gte": local_day_bounds_utc(start, user.get("timezone", "Asia/Kolkata"))[0],
                "$lt": local_day_bounds_utc(end, user.get("timezone", "Asia/Kolkata"))[1],
            },
        },
        _DOC_PROJECTION,
    ).sort("transaction_date", 1))


def _category_names(db: Database, user_id: ObjectId) -> dict[Any, str]:
    return {
        row["_id"]: row["name"]
        for row in db.categories.find({"user_id": user_id}, {"name": 1})
    }


def _summarize(
    docs: list[dict[str, Any]],
    names: dict[Any, str],
    timezone: str,
    start: date,
    end: date,
) -> dict[str, Any]:
    """Aggregate preloaded documents that fall inside the local calendar range."""
    first_day, last_day = start.isoformat(), end.isoformat()
    income = 0
    expense = 0
    day_values: dict[str, dict[str, int]] = {}
    week_values: dict[str, dict[str, int]] = {}
    month_values: dict[str, dict[str, int]] = {}
    year_values: dict[str, dict[str, int]] = {}
    category_values: dict[Any, dict[str, int]] = {}
    counted = 0
    for doc in docs:
        when = format_in_timezone(doc["transaction_date"], timezone).date()
        day_key = when.isoformat()
        if day_key < first_day or day_key > last_day:
            continue
        counted += 1
        amount = int(doc["amount_minor"])
        kind = doc["type"]
        week_key = (when - timedelta(days=when.weekday())).isoformat()
        month_key = when.strftime("%Y-%m")
        year_key = str(when.year)
        for key, group in (
            (day_key, day_values), (week_key, week_values),
            (month_key, month_values), (year_key, year_values),
        ):
            totals = group.setdefault(key, {"income_minor": 0, "expenses_minor": 0, "transaction_count": 0})
            # A transfer only changes which pocket holds the money, so it is neither
            # income nor spending and must not reach a category total.
            if kind == "income":
                totals["income_minor"] += amount
            elif kind == "expense":
                totals["expenses_minor"] += amount
            totals["transaction_count"] += 1
        if kind == "income":
            income += amount
        elif kind == "expense":
            expense += amount
            category_id = doc.get("category_id")
            totals = category_values.setdefault(category_id, {"amount_minor": 0, "transaction_count": 0})
            totals["amount_minor"] += amount
            totals["transaction_count"] += 1

    category_breakdown = [
        {
            "category_id": str(category_id) if category_id else None,
            "name": names.get(category_id, "Other"),
            **totals,
        }
        for category_id, totals in category_values.items()
    ]
    category_breakdown.sort(key=lambda item: item["amount_minor"], reverse=True)
    highest_spending_days = [
        {
            "date": day,
            "amount_minor": totals["expenses_minor"],
            "transaction_count": totals["transaction_count"],
        }
        for day, totals in day_values.items()
        if totals["expenses_minor"] > 0
    ]
    highest_spending_days.sort(key=lambda item: item["amount_minor"], reverse=True)
    return {
        "income_minor": income,
        "expenses_minor": expense,
        "net_minor": income - expense,
        "savings_rate_percent": calculate_savings_rate(income - expense, income),
        "transaction_count": counted,
        "daily": [{"date": key, **day_values[key]} for key in sorted(day_values)],
        "weekly": [{"week_start": key, **week_values[key]} for key in sorted(week_values)],
        "monthly": [{"month": key, **month_values[key]} for key in sorted(month_values)],
        "yearly": [{"year": key, **year_values[key]} for key in sorted(year_values)],
        "category_breakdown": category_breakdown,
        "highest_spending_days": highest_spending_days,
    }


def _aggregate(db: Database, user: dict[str, Any], start: date, end: date) -> dict[str, Any]:
    timezone = user.get("timezone", "Asia/Kolkata")
    return _summarize(_fetch_docs(db, user, start, end), _category_names(db, user["_id"]), timezone, start, end)


def analytics_summary(db: Database, user: dict[str, Any], start: str | None, end: str | None) -> dict[str, Any]:
    timezone = user.get("timezone", "Asia/Kolkata")
    start_date, end_date = _parse_range(start, end, timezone)
    duration = end_date - start_date + timedelta(days=1)
    previous_end = start_date - timedelta(days=1)
    previous_start = previous_end - duration + timedelta(days=1)
    # One read covers both periods; the pure summariser slices them apart.
    docs = _fetch_docs(db, user, previous_start, end_date)
    names = _category_names(db, user["_id"])
    result = _summarize(docs, names, timezone, start_date, end_date)
    previous = _summarize(docs, names, timezone, previous_start, previous_end)
    result.update({
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "previous_period": {
            "start_date": previous_start.isoformat(),
            "end_date": previous_end.isoformat(),
            "income_minor": previous["income_minor"],
            "expenses_minor": previous["expenses_minor"],
            "net_minor": previous["net_minor"],
        },
    })
    return result


def dashboard_overview(db: Database, user: dict[str, Any], month: str | None) -> dict[str, Any]:
    timezone = user.get("timezone", "Asia/Kolkata")
    today = format_in_timezone(utc_now(), timezone).date()
    try:
        selected_month = date.fromisoformat(f"{month}-01") if month else today.replace(day=1)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Month must use YYYY-MM format.") from exc
    if selected_month.day != 1:
        selected_month = selected_month.replace(day=1)
    month_start = selected_month
    month_end = date(
        selected_month.year + (1 if selected_month.month == 12 else 0),
        1 if selected_month.month == 12 else selected_month.month + 1,
        1,
    ) - timedelta(days=1)
    previous_month = date(
        selected_month.year - (1 if selected_month.month == 1 else 0),
        12 if selected_month.month == 1 else selected_month.month - 1,
        1,
    )
    previous_month_end = selected_month - timedelta(days=1)
    trend_year, trend_month_index = divmod(selected_month.year * 12 + selected_month.month - 1 - 5, 12)
    trend_start = date(trend_year, trend_month_index + 1, 1)
    week_start = today - timedelta(days=6)

    load_start = min(month_start, previous_month, trend_start)
    docs = _fetch_docs(db, user, load_start, month_end)
    if not (load_start <= week_start and today <= month_end):
        docs += _fetch_docs(db, user, week_start, today)
    names = _category_names(db, user["_id"])

    def summarize(start: date, end: date) -> dict[str, Any]:
        return _summarize(docs, names, timezone, start, end)

    current = summarize(month_start, month_end)
    previous = summarize(previous_month, previous_month_end)
    monthly_trend = summarize(trend_start, month_end)["monthly"]
    # The "Weekly spending" panel plots the last seven calendar days, so it needs
    # per-day rows; week-bucketed rows would label the chart with an undefined date.
    weekly_rows = summarize(week_start, today)["daily"]

    balance = daily_summary(db, user, today)
    _, recent_end = local_day_bounds_utc(today, timezone)
    recent = list(db.transactions.find({
        "user_id": user["_id"], "status": {"$ne": "deleted"}, "transaction_date": {"$lt": recent_end},
    }).sort("transaction_date", -1).limit(5))
    budgets = list_budgets(db, user)
    monthly_budgets = [item for item in budgets if item["period"] == "monthly"]
    budget_overview = {
        "amount_minor": sum(item["amount_minor"] for item in monthly_budgets),
        "spent_minor": sum(item["spent_minor"] for item in monthly_budgets),
        "remaining_minor": sum(item["remaining_minor"] for item in monthly_budgets),
        "budgets": monthly_budgets,
    }
    top_category = current["category_breakdown"][0] if current["category_breakdown"] else None
    insight = (
        f"{top_category['name']} is your highest expense category for this month."
        if top_category else "Add transactions to see a useful spending insight here."
    )
    return {
        "month": selected_month.strftime("%Y-%m"),
        "income_minor": current["income_minor"],
        "expenses_minor": current["expenses_minor"],
        "net_minor": current["net_minor"],
        "savings_rate_percent": current["savings_rate_percent"],
        "closing_balance_minor": balance["closing_balance_minor"],
        "balance_breakdown": balance_by_payment_method(db, user),
        "previous_month": {
            "income_minor": previous["income_minor"],
            "expenses_minor": previous["expenses_minor"],
            "net_minor": previous["net_minor"],
        },
        "daily_spending": current["daily"],
        "weekly_spending": weekly_rows,
        "monthly_spending": monthly_trend,
        "category_breakdown": current["category_breakdown"],
        "recent_transactions": [serialize_transaction(doc) for doc in recent],
        "budget_overview": budget_overview,
        "insight": insight,
    }
