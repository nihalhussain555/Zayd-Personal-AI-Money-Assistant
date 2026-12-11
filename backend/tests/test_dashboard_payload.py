"""Payload-shape and performance regressions for the dashboard/analytics read path.

The blank-screen incident came from the dashboard contract: the API returned
week-bucketed rows for `weekly_spending` while the client formatted `row.date`,
so an invalid date reached the render path. These tests pin the contract.
"""
from collections.abc import Iterator
from datetime import date, timedelta

import mongomock
import pytest
from fastapi.testclient import TestClient

from app.database.mongo import ensure_indexes, set_database_override
from app.main import create_app


@pytest.fixture()
def client() -> Iterator[TestClient]:
    db = mongomock.MongoClient().zayd_dashboard_test
    ensure_indexes(db)
    set_database_override(db)
    with TestClient(create_app()) as test_client:
        yield test_client
    set_database_override(None)


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def funded_client(client: TestClient) -> tuple[TestClient, dict]:
    """Four entries on today plus one 45 days back, so month/week/range maths
    stays deterministic whatever day the suite runs on."""
    response = client.post("/api/auth/register", json={
        "name": "Dashboard Test", "email": "dashboard-owner@example.com",
        "password": "secure-pass-123", "opening_balance": "5000",
    })
    assert response.status_code == 201, response.text
    token = response.json()["access_token"]
    categories = {
        item["name"]: item
        for item in client.get("/api/categories", headers=auth(token)).json()
    }
    today = date.today()
    entries = [
        (today, "expense", "400", "Lunch", "Food"),
        (today, "expense", "150", "Bus", "Transportation"),
        (today, "expense", "900", "Groceries run", "Groceries"),
        (today, "income", "3000", "Freelance", "Freelancing"),
        (today - timedelta(days=45), "expense", "1200", "Old rent share", "Bills"),
    ]
    for day, kind, amount, description, category in entries:
        created = client.post("/api/transactions", headers=auth(token), json={
            "type": kind, "amount": amount, "description": description,
            "category_id": categories[category]["id"], "transaction_date": f"{day.isoformat()}T09:30:00",
        })
        assert created.status_code == 201, created.text
    return client, {"token": token, "categories": categories, "today": today}


def test_weekly_spending_rows_are_dateable_for_the_chart(funded_client) -> None:
    client, ctx = funded_client
    today = ctx["today"]
    overview = client.get("/api/dashboard/overview", headers=auth(ctx["token"]))
    assert overview.status_code == 200, overview.text
    body = overview.json()

    # The client renders a weekday label per row, so every row needs a real date.
    assert body["weekly_spending"], "expected last-7-day rows to be present"
    for row in body["weekly_spending"]:
        assert date.fromisoformat(row["date"])  # raises if the key is missing
        assert "expenses_minor" in row
    for row in body["daily_spending"]:
        date.fromisoformat(row["date"])
    for row in body["monthly_spending"]:
        assert len(row["month"]) == 7 and row["month"][4] == "-"

    assert [row["date"] for row in body["weekly_spending"]] == [today.isoformat()]
    assert body["weekly_spending"][0]["expenses_minor"] == 145_000


def test_dashboard_totals_stay_arithmetic_exact(funded_client) -> None:
    client, ctx = funded_client
    body = client.get("/api/dashboard/overview", headers=auth(ctx["token"])).json()
    assert body["month"] == ctx["today"].isoformat()[:7]
    assert body["income_minor"] == 300_000
    assert body["expenses_minor"] == 145_000
    assert body["net_minor"] == 155_000
    # 5000 opening + 3000 income - (1450 this month + 1200 older), in paise.
    assert body["closing_balance_minor"] == 535_000
    assert body["category_breakdown"][0]["name"] == "Groceries"
    assert body["insight"].endswith("is your highest expense category for this month.")
    assert len(body["recent_transactions"]) == 5


def test_overview_month_param_selects_another_month(funded_client) -> None:
    client, ctx = funded_client
    older_month = (ctx["today"] - timedelta(days=45)).isoformat()[:7]
    body = client.get(
        "/api/dashboard/overview", headers=auth(ctx["token"]), params={"month": older_month},
    ).json()
    assert body["month"] == older_month
    assert body["expenses_minor"] == 120_000
    assert body["income_minor"] == 0
    assert body["closing_balance_minor"] == 535_000
    bad = client.get("/api/dashboard/overview", headers=auth(ctx["token"]), params={"month": "December 2026"})
    assert bad.status_code == 400
    assert "YYYY-MM" in bad.json()["detail"]


def test_budget_batch_totals_match_per_budget_values(funded_client) -> None:
    client, ctx = funded_client
    token, categories = ctx["token"], ctx["categories"]
    for name, limit in (("Food", "1000"), ("Groceries", "1000"), ("Transportation", "50")):
        created = client.post("/api/budgets", headers=auth(token), json={
            "amount": limit, "period": "monthly", "category_id": categories[name]["id"],
        })
        assert created.status_code == 201, created.text

    listed = client.get("/api/budgets", headers=auth(token)).json()
    assert len(listed) == 3
    assert {item["category_name"]: item["spent_minor"] for item in listed} == {
        "Food": 40_000, "Groceries": 90_000, "Transportation": 15_000,
    }
    for item in listed:
        single = client.get(f"/api/budgets/{item['id']}", headers=auth(token)).json()
        assert single["spent_minor"] == item["spent_minor"]
        assert single["percent_used"] == item["percent_used"]
        assert single["period_start"] == item["period_start"]

    overview = client.get("/api/dashboard/overview", headers=auth(token)).json()
    budget_overview = overview["budget_overview"]
    assert budget_overview["amount_minor"] == 205_000
    assert budget_overview["spent_minor"] == 145_000
    # The Transportation budget (₹50) is already overspent, so it contributes 0 remaining.
    assert budget_overview["remaining_minor"] == 70_000
    assert len(budget_overview["budgets"]) == 3


def test_uncategorised_budget_totals_all_expenses(funded_client) -> None:
    client, ctx = funded_client
    created = client.post("/api/budgets", headers=auth(ctx["token"]), json={
        "name": "Overall", "amount": "5000", "period": "monthly",
    })
    assert created.status_code == 201, created.text
    assert created.json()["spent_minor"] == 145_000
    assert client.get("/api/budgets", headers=auth(ctx["token"])).json()[0]["spent_minor"] == 145_000


def test_analytics_previous_period_is_the_equal_window_before(funded_client) -> None:
    client, ctx = funded_client
    today = ctx["today"]
    start = today - timedelta(days=30)
    body = client.get("/api/analytics/summary", headers=auth(ctx["token"]), params={
        "start": start.isoformat(), "end": today.isoformat(),
    }).json()
    assert body["expenses_minor"] == 145_000
    assert body["income_minor"] == 300_000
    assert body["transaction_count"] == 4
    previous = body["previous_period"]
    assert date.fromisoformat(previous["end_date"]) == start - timedelta(days=1)
    assert previous["expenses_minor"] == 120_000
    assert previous["income_minor"] == 0


def test_every_response_carries_a_request_id(client: TestClient) -> None:
    response = client.get("/api/health")
    request_id = response.headers.get("x-request-id")
    assert request_id and len(request_id) >= 8
    assert response.headers["cache-control"] == "no-store"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    # A client-supplied id is honoured so a browser log can be matched server-side.
    echoed = client.get("/api/health", headers={"X-Request-ID": "frontend-probe-42"})
    assert echoed.headers["x-request-id"] == "frontend-probe-42"
    assert client.get("/api/health").headers["x-request-id"] != "frontend-probe-42"


def test_database_failure_returns_a_clean_500(client: TestClient) -> None:
    """A crashing route must not leak a traceback body to the browser."""
    from app.api import transactions as transactions_api

    def explode(*_args, **_kwargs):
        raise RuntimeError("simulated atlas failure")

    original = transactions_api.list_transactions
    transactions_api.list_transactions = explode
    try:
        with TestClient(create_app(), raise_server_exceptions=False) as raw_client:
            register = raw_client.post("/api/auth/register", json={
                "name": "Failure Test", "email": "failure@example.com", "password": "secure-pass-123",
            })
            response = raw_client.get("/api/transactions", headers=auth(register.json()["access_token"]))
            assert response.status_code == 500
            body = response.json()
            assert body["detail"] == "The server could not complete this request. Please try again."
            assert body["request_id"] == response.headers["x-request-id"]
            assert "error" not in body
            assert "simulated atlas failure" not in response.text
            assert "Traceback" not in response.text
    finally:
        transactions_api.list_transactions = original
