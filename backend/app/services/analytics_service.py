from datetime import date, timedelta
from typing import Any

from bson import ObjectId
from fastapi import HTTPException
from pymongo.database import Database

from app.services.budget_service import list_budgets
from app.services.transaction_service import daily_summary, serialize_transaction
from app.utils.money import calculate_savings_rate
from app.utils.timezone import local_day_bounds_utc, local_month_bounds_utc, format_in_timezone, utc_now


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


def _aggregate(db: Database, user: dict[str, Any], start: date, end: date) -> dict[str, Any]:
    timezone = user.get("timezone", "Asia/Kolkata")
    start_utc = local_day_bounds_utc(start, timezone)[0]
    end_utc = local_day_bounds_utc(end, timezone)[1]
    docs = list(db.transactions.find({
        "user_id": user["_id"],
        "status": "confirmed",
        "transaction_date": {"$gte": start_utc, "$lt": end_utc},
    }).sort("transaction_date", 1))

    income = 0
    expense = 0
    day_values: dict[str, dict[str, int]] = {}
    week_values: dict[str, dict[str, int]] = {}
    month_values: dict[str, dict[str, int]] = {}
    year_values: dict[str, dict[str, int]] = {}
    category_values: dict[ObjectId, dict[str, int]] = {}
    for doc in docs:
        amount = int(doc["amount_minor"])
        kind = doc["type"]
        when = format_in_timezone(doc["transaction_date"], timezone).date()
        day_key = when.isoformat()
        week_key = (when - timedelta(days=when.weekday())).isoformat()
        month_key = when.strftime("%Y-%m")
        year_key = str(when.year)
        for key, group in ((day_key, day_values), (week_key, week_values), (month_key, month_values), (year_key, year_values)):
            totals = group.setdefault(key, {"income_minor": 0, "expenses_minor": 0, "transaction_count": 0})
            totals["income_minor" if kind == "income" else "expenses_minor"] += amount
            totals["transaction_count"] += 1
        if kind == "income":
            income += amount
        else:
            expense += amount
            category_id = doc["category_id"]
            totals = category_values.setdefault(category_id, {"amount_minor": 0, "transaction_count": 0})
            totals["amount_minor"] += amount
            totals["transaction_count"] += 1

    categories = {
        row["_id"]: row
        for row in db.categories.find({"user_id": user["_id"]}, {"name": 1, "type": 1})
    }
    category_breakdown = [
        {
            "category_id": str(category_id),
            "name": categories.get(category_id, {}).get("name", "Other"),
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
        "transaction_count": len(docs),
        "daily": [{"date": key, **day_values[key]} for key in sorted(day_values)],
        "weekly": [{"week_start": key, **week_values[key]} for key in sorted(week_values)],
        "monthly": [{"month": key, **month_values[key]} for key in sorted(month_values)],
        "yearly": [{"year": key, **year_values[key]} for key in sorted(year_values)],
        "category_breakdown": category_breakdown,
        "highest_spending_days": highest_spending_days,
    }


def analytics_summary(db: Database, user: dict[str, Any], start: str | None, end: str | None) -> dict[str, Any]:
    start_date, end_date = _parse_range(start, end, user.get("timezone", "Asia/Kolkata"))
    result = _aggregate(db, user, start_date, end_date)
    duration = end_date - start_date + timedelta(days=1)
    previous_end = start_date - timedelta(days=1)
    previous_start = previous_end - duration + timedelta(days=1)
    previous = _aggregate(db, user, previous_start, previous_end)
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
    current = _aggregate(db, user, month_start, month_end)
    previous_month = date(selected_month.year - (1 if selected_month.month == 1 else 0), 12 if selected_month.month == 1 else selected_month.month - 1, 1)
    previous_end = selected_month - timedelta(days=1)
    previous = _aggregate(db, user, previous_month, previous_end)
    balance = daily_summary(db, user, today)
    _, recent_end = local_day_bounds_utc(today, timezone)
    recent = list(db.transactions.find({
        "user_id": user["_id"], "status": {"$ne": "deleted"}, "transaction_date": {"$lt": recent_end},
    }).sort("transaction_date", -1).limit(5))
    budgets = list_budgets(db, user)
    budget_overview = {
        "amount_minor": sum(item["amount_minor"] for item in budgets if item["period"] == "monthly"),
        "spent_minor": sum(item["spent_minor"] for item in budgets if item["period"] == "monthly"),
        "remaining_minor": sum(item["remaining_minor"] for item in budgets if item["period"] == "monthly"),
        "budgets": [item for item in budgets if item["period"] == "monthly"],
    }
    top_category = current["category_breakdown"][0] if current["category_breakdown"] else None
    insight = (
        f"{top_category['name']} is your highest expense category for this month."
        if top_category else "Add transactions to see a useful spending insight here."
    )
    trend_year, trend_month_index = divmod(selected_month.year * 12 + selected_month.month - 1 - 5, 12)
    trend_start = date(trend_year, trend_month_index + 1, 1)
    monthly_trend = _aggregate(db, user, trend_start, month_end)["monthly"]
    weekly_trend = _aggregate(db, user, today - timedelta(days=6), today)["daily"]
    return {
        "month": selected_month.strftime("%Y-%m"),
        "income_minor": current["income_minor"],
        "expenses_minor": current["expenses_minor"],
        "net_minor": current["net_minor"],
        "savings_rate_percent": current["savings_rate_percent"],
        "closing_balance_minor": balance["closing_balance_minor"],
        "previous_month": {
            "income_minor": previous["income_minor"],
            "expenses_minor": previous["expenses_minor"],
            "net_minor": previous["net_minor"],
        },
        "daily_spending": current["daily"],
        "weekly_spending": weekly_trend,
        "weekly_spending": current["weekly"],
        "monthly_spending": monthly_trend,
        "category_breakdown": current["category_breakdown"],
        "recent_transactions": [serialize_transaction(doc) for doc in recent],
        "budget_overview": budget_overview,
        "insight": insight,
    }
