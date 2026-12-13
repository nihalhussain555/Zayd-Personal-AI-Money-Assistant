from collections.abc import Iterator
from datetime import date, timedelta

import mongomock
import pytest
from fastapi.testclient import TestClient

from app.database.mongo import ensure_indexes, set_database_override
from app.main import create_app


@pytest.fixture()
def client() -> Iterator[TestClient]:
    db = mongomock.MongoClient().zayd_features_test
    ensure_indexes(db)
    set_database_override(db)
    with TestClient(create_app()) as test_client:
        yield test_client
    set_database_override(None)


def register(client: TestClient, email: str) -> tuple[str, str]:
    response = client.post("/api/auth/register", json={
        "name": "Feature Test", "email": email, "password": "secure-pass-123", "opening_balance": "1000",
    })
    assert response.status_code == 201, response.text
    body = response.json()
    return body["access_token"], body["user"]["id"]


def headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health_route_and_docs(client: TestClient) -> None:
    root = client.get("/")
    health = client.get("/api/health")
    docs = client.get("/docs")

    assert root.status_code == 200
    assert root.json()["health"] == "/api/health"
    assert health.status_code == 200, health.text
    assert health.json()["status"] == "ok"
    assert docs.status_code == 200


def test_budget_uses_confirmed_expenses_and_is_user_scoped(client: TestClient) -> None:
    token, _ = register(client, "budget-owner@example.com")
    other_token, _ = register(client, "budget-other@example.com")
    auth = headers(token)
    categories = client.get("/api/categories?type=expense", headers=auth).json()
    food = next(item for item in categories if item["name"] == "Food")
    today = date.today().isoformat()
    created = client.post("/api/budgets", headers=auth, json={
        "amount": "500", "period": "monthly", "category_id": food["id"],
    })
    assert created.status_code == 201, created.text
    budget_id = created.json()["id"]

    transaction = client.post("/api/transactions", headers=auth, json={
        "type": "expense", "amount": "125.50", "description": "Lunch",
        "category_id": food["id"], "transaction_date": f"{today}T12:00:00",
    })
    assert transaction.status_code == 201, transaction.text

    refreshed = client.get(f"/api/budgets/{budget_id}", headers=auth)
    assert refreshed.status_code == 200
    assert refreshed.json()["spent_minor"] == 12_550
    assert refreshed.json()["remaining_minor"] == 37_450
    assert refreshed.json()["percent_used"] == 25.1
    assert client.get(f"/api/budgets/{budget_id}", headers=headers(other_token)).status_code == 404
    assert client.post("/api/budgets", headers=auth, json={
        "amount": "700", "period": "monthly", "category_id": food["id"],
    }).status_code == 409


def test_savings_contributions_are_explicit_and_do_not_change_balance(client: TestClient) -> None:
    token, _ = register(client, "savings-owner@example.com")
    auth = headers(token)
    created = client.post("/api/savings-goals", headers=auth, json={
        "name": "Emergency fund", "target_amount": "10000", "target_date": "2027-12-31",
    })
    assert created.status_code == 201, created.text
    goal_id = created.json()["id"]
    assert created.json()["saved_minor"] == 0

    contributed = client.post(f"/api/savings-goals/{goal_id}/contributions", headers=auth, json={
        "amount": "250.25", "contribution_date": date.today().isoformat(), "note": "Monthly saving",
    })
    assert contributed.status_code == 201, contributed.text
    assert contributed.json()["saved_minor"] == 25_025
    assert contributed.json()["remaining_minor"] == 974_975
    assert len(contributed.json()["contributions"]) == 1

    balance = client.get(f"/api/dashboard/daily?day={date.today().isoformat()}", headers=auth)
    assert balance.status_code == 200
    assert balance.json()["closing_balance_minor"] == 100_000


def test_analytics_and_dashboard_overview_use_actual_transactions(client: TestClient) -> None:
    token, _ = register(client, "analytics-owner@example.com")
    auth = headers(token)
    categories = client.get("/api/categories", headers=auth).json()
    food = next(item for item in categories if item["name"] == "Food")
    salary = next(item for item in categories if item["name"] == "Salary")
    today = date.today().isoformat()
    for kind, amount, description, category_id in [
        ("expense", "75.50", "Lunch", food["id"]),
        ("income", "500", "Stipend", salary["id"]),
    ]:
        response = client.post("/api/transactions", headers=auth, json={
            "type": kind, "amount": amount, "description": description,
            "category_id": category_id, "transaction_date": f"{today}T10:00:00",
        })
        assert response.status_code == 201, response.text

    analytics = client.get(f"/api/analytics/summary?start={today}&end={today}", headers=auth)
    assert analytics.status_code == 200, analytics.text
    assert analytics.json()["income_minor"] == 50_000
    assert analytics.json()["expenses_minor"] == 7_550
    assert analytics.json()["net_minor"] == 42_450
    assert analytics.json()["category_breakdown"][0]["name"] == "Food"

    month = today[:7]
    dashboard = client.get(f"/api/dashboard/overview?month={month}", headers=auth)
    assert dashboard.status_code == 200, dashboard.text
    assert dashboard.json()["income_minor"] == 50_000
    assert dashboard.json()["expenses_minor"] == 7_550
    assert len(dashboard.json()["recent_transactions"]) == 2
    for selected_month in ("2026-01", "2026-06", "2026-12"):
        trend = client.get(f"/api/dashboard/overview?month={selected_month}", headers=auth)
        assert trend.status_code == 200, trend.text


def test_opening_balance_edit_recalculates_the_account_balance(client: TestClient) -> None:
    token, _ = register(client, "balance-editor@example.com")
    auth = headers(token)
    categories = client.get("/api/categories?type=expense", headers=auth).json()
    today = date.today().isoformat()
    created = client.post("/api/transactions", headers=auth, json={
        "type": "expense", "amount": "250", "description": "Notebook",
        "category_id": categories[0]["id"], "transaction_date": f"{today}T11:00:00",
    })
    assert created.status_code == 201, created.text

    before = client.get(f"/api/dashboard/daily?day={today}", headers=auth)
    assert before.json()["closing_balance_minor"] == 75_000

    updated = client.put("/api/auth/me", headers=auth, json={"opening_balance": "1200.75"})
    assert updated.status_code == 200, updated.text
    assert updated.json()["opening_balance_minor"] == 120_075

    after = client.get(f"/api/dashboard/daily?day={today}", headers=auth)
    assert after.json()["closing_balance_minor"] == 95_075

    rejected = client.put("/api/auth/me", headers=auth, json={"opening_balance": "not-a-number"})
    assert rejected.status_code == 400
    assert client.get(f"/api/dashboard/daily?day={today}", headers=auth).json()["closing_balance_minor"] == 95_075


def test_dashboard_breaks_the_balance_down_per_payment_method(client: TestClient) -> None:
    token, _ = register(client, "method-balances@example.com")   # opening balance 1000
    auth = headers(token)
    categories = client.get("/api/categories", headers=auth).json()
    food = next(item for item in categories if item["name"] == "Food")
    salary = next(item for item in categories if item["name"] == "Salary")
    today = date.today().isoformat()
    entries = [
        ("income", "3000", salary["id"], "Cash"),
        ("expense", "1200", food["id"], "Cash"),
        ("expense", "450.25", food["id"], "UPI"),
        ("income", "900", salary["id"], "Bank Transfer"),
    ]
    for kind, amount, category_id, method in entries:
        created = client.post("/api/transactions", headers=auth, json={
            "type": kind, "amount": amount, "description": f"{method} {kind}",
            "category_id": category_id, "transaction_date": f"{today}T09:30:00",
            "payment_method": method,
        })
        assert created.status_code == 201, created.text
    # A future-dated entry must not move today's balances.
    future = client.post("/api/transactions", headers=auth, json={
        "type": "expense", "amount": "777", "description": "Planned trip",
        "category_id": food["id"], "transaction_date": f"{date.today() + timedelta(days=6)}T09:00:00",
        "payment_method": "UPI",
    })
    assert future.status_code == 201, future.text
    pending = client.post("/api/transactions", headers=auth, json={
        "type": "expense", "amount": "50", "description": "Awaiting approval",
        "category_id": food["id"], "transaction_date": f"{today}T09:00:00",
        "payment_method": "Cash", "status": "pending",
    })
    assert pending.status_code == 201, pending.text

    dashboard = client.get(f"/api/dashboard/overview?month={today[:7]}", headers=auth)
    assert dashboard.status_code == 200, dashboard.text
    breakdown = dashboard.json()["balance_breakdown"]
    assert breakdown["opening_balance_minor"] == 100_000
    assert breakdown["net_flow_minor"] == 224_975
    assert [item["payment_method"] for item in breakdown["methods"]] == ["Cash", "UPI", "Bank Transfer"]
    cash, upi, bank = breakdown["methods"]
    assert (cash["income_minor"], cash["expenses_minor"], cash["net_minor"]) == (300_000, 120_000, 180_000)
    assert cash["transaction_count"] == 2
    assert (upi["income_minor"], upi["expenses_minor"], upi["net_minor"]) == (0, 45_025, -45_025)
    assert (bank["income_minor"], bank["expenses_minor"], bank["net_minor"]) == (90_000, 0, 90_000)
    assert breakdown["total_minor"] == 100_000 + 180_000 - 45_025 + 90_000
    # The card total is the same money the dashboard reports as the balance.
    assert breakdown["total_minor"] == dashboard.json()["closing_balance_minor"]
    assert sum(item["net_minor"] for item in breakdown["methods"]) == breakdown["net_flow_minor"]
    # Nothing was assigned yet, so the opening money sits in Cash and the pockets total the balance.
    assert (cash["balance_minor"], upi["balance_minor"], bank["balance_minor"]) == (280_000, -45_025, 90_000)
    assert sum(item["balance_minor"] for item in breakdown["methods"]) == breakdown["total_minor"]
    assert breakdown["opening_unallocated_minor"] == 0

    updated = client.put("/api/auth/me", headers=auth, json={"opening_balance": "500"})
    assert updated.status_code == 200, updated.text
    moved = client.get(f"/api/dashboard/overview?month={today[:7]}", headers=auth).json()["balance_breakdown"]
    assert moved["opening_balance_minor"] == 50_000
    assert moved["total_minor"] == 50_000 + 224_975
    assert [item["payment_method"] for item in moved["methods"]] == ["Cash", "UPI", "Bank Transfer"]
    assert next(item for item in moved["methods"] if item["payment_method"] == "Cash")["balance_minor"] == 230_000

    split = client.put("/api/auth/me", headers=auth, json={
        "opening_balance": "6000",
        "opening_balance_allocation": [
            {"payment_method": "Cash", "amount": "3500"},
            {"payment_method": "UPI", "amount": "1500"},
            {"payment_method": "Bank Transfer", "amount": "0"},
        ],
    })
    assert split.status_code == 200, split.text
    assert split.json()["opening_balance_allocation"] == [
        {"payment_method": "Cash", "amount_minor": 350_000},
        {"payment_method": "UPI", "amount_minor": 150_000},
    ]
    split_board = client.get(f"/api/dashboard/overview?month={today[:7]}", headers=auth).json()["balance_breakdown"]
    assert [item["payment_method"] for item in split_board["methods"]] == ["Cash", "UPI", "Bank Transfer"]
    assert [item["balance_minor"] for item in split_board["methods"]] == [530_000, 104_975, 90_000]
    assert split_board["opening_unallocated_minor"] == 100_000
    assert split_board["total_minor"] == 600_000 + 224_975
    assert sum(item["balance_minor"] for item in split_board["methods"]) + split_board[
        "opening_unallocated_minor"
    ] == split_board["total_minor"]

    # Editing only the total moves the difference into Cash instead of stranding it.
    grew = client.put("/api/auth/me", headers=auth, json={"opening_balance": "7000"})
    assert grew.status_code == 200, grew.text
    assert grew.json()["opening_balance_allocation"] == [
        {"payment_method": "Cash", "amount_minor": 550_000},
        {"payment_method": "UPI", "amount_minor": 150_000},
    ]
    grew_board = client.get(f"/api/dashboard/overview?month={today[:7]}", headers=auth).json()["balance_breakdown"]
    assert grew_board["opening_unallocated_minor"] == 0
    assert sum(item["balance_minor"] for item in grew_board["methods"]) == grew_board["total_minor"]

    over = client.put("/api/auth/me", headers=auth, json={
        "opening_balance_allocation": [{"payment_method": "Cash", "amount": "9000"}],
    })
    assert over.status_code == 400
    assert "adds up to more" in over.json()["detail"]


def test_dashboard_keeps_an_unassigned_opening_balance_visible(client: TestClient) -> None:
    token, _ = register(client, "partial-split@example.com")     # opening balance 1000
    auth = headers(token)
    assigned = client.put("/api/auth/me", headers=auth, json={
        "opening_balance_allocation": [{"payment_method": "UPI", "amount": "400"}],
    })
    assert assigned.status_code == 200, assigned.text
    # An account with no transactions still reports the pocket it holds opening money in.
    board = client.get("/api/dashboard/overview", headers=auth).json()["balance_breakdown"]
    assert [item["payment_method"] for item in board["methods"]] == ["UPI"]
    assert board["methods"][0]["balance_minor"] == 40_000
    assert board["methods"][0]["transaction_count"] == 0
    assert board["opening_allocated_minor"] == 40_000
    assert board["opening_unallocated_minor"] == 60_000
    assert board["total_minor"] == 100_000

    cleared = client.put("/api/auth/me", headers=auth, json={"opening_balance_allocation": []})
    assert cleared.status_code == 200, cleared.text
    assert cleared.json()["opening_balance_allocation"] == [
        {"payment_method": "Cash", "amount_minor": 100_000}
    ]

