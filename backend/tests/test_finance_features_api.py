from collections.abc import Iterator
from datetime import date, timedelta
from decimal import Decimal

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


def split_wallets(client: TestClient, auth: dict[str, str], cash: str, upi: str) -> None:
    """Give the account an opening balance held partly in Cash and partly in UPI."""
    total = Decimal(cash) + Decimal(upi)
    response = client.put("/api/auth/me", headers=auth, json={
        "opening_balance": str(total),
        "opening_balance_allocation": [
            {"payment_method": "Cash", "amount": cash},
            {"payment_method": "UPI", "amount": upi},
        ],
    })
    assert response.status_code == 200, response.text


def wallets_of(board: dict) -> dict[str, int]:
    return {item["payment_method"]: item["balance_minor"] for item in board["wallets"]}


def test_transfer_moves_money_between_pockets_without_touching_the_total(client: TestClient) -> None:
    token, _ = register(client, "transfer-owner@example.com")
    auth = headers(token)
    split_wallets(client, auth, "3000", "2000")
    today = date.today().isoformat()

    def board() -> dict:
        return client.get(f"/api/dashboard/overview?month={today[:7]}", headers=auth).json()["balance_breakdown"]

    before = board()
    assert wallets_of(before) == {"UPI": 200_000, "Cash": 300_000}
    assert before["total_minor"] == 500_000

    created = client.post("/api/transactions", headers=auth, json={
        "type": "transfer", "amount": "1000", "description": "UPI to Cash",
        "transaction_date": f"{today}T12:00:00",
        "payment_method": "UPI", "to_payment_method": "Cash",
    })
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["type"] == "transfer"
    assert body["category_id"] is None
    assert (body["payment_method"], body["to_payment_method"]) == ("UPI", "Cash")

    after = board()
    # UPI drops, Cash rises by the same money, so the total and the account balance hold.
    assert wallets_of(after) == {"UPI": 100_000, "Cash": 400_000}
    assert after["total_minor"] == before["total_minor"] == 500_000
    assert sum(item["balance_minor"] for item in after["methods"]) == after["total_minor"]
    upi = next(item for item in after["methods"] if item["payment_method"] == "UPI")
    cash = next(item for item in after["methods"] if item["payment_method"] == "Cash")
    assert (upi["transfer_out_minor"], upi["transfer_in_minor"]) == (100_000, 0)
    assert (cash["transfer_in_minor"], cash["transfer_out_minor"]) == (100_000, 0)

    # A transfer is not income and not spending, anywhere the user is shown totals.
    dashboard = client.get(f"/api/dashboard/overview?month={today[:7]}", headers=auth).json()
    assert (dashboard["income_minor"], dashboard["expenses_minor"], dashboard["net_minor"]) == (0, 0, 0)
    assert dashboard["closing_balance_minor"] == 500_000
    analytics = client.get(f"/api/analytics/summary?start={today}&end={today}", headers=auth)
    assert analytics.json()["income_minor"] == 0
    assert analytics.json()["expenses_minor"] == 0
    assert analytics.json()["category_breakdown"] == []
    daily = client.get(f"/api/dashboard/daily?day={today}", headers=auth).json()
    assert (daily["income_minor"], daily["expenses_minor"], daily["net_minor"]) == (0, 0, 0)
    assert daily["closing_balance_minor"] == 500_000


def test_transfer_cannot_empty_a_pocket_it_does_not_fill(client: TestClient) -> None:
    token, _ = register(client, "transfer-guard@example.com")
    auth = headers(token)
    split_wallets(client, auth, "3000", "2000")
    today = date.today().isoformat()
    food = next(item for item in client.get("/api/categories?type=expense", headers=auth).json()
                if item["name"] == "Food")

    rejected = client.post("/api/transactions", headers=auth, json={
        "type": "transfer", "amount": "2500", "description": "Too much",
        "transaction_date": f"{today}T12:00:00",
        "payment_method": "UPI", "to_payment_method": "Cash",
    })
    assert rejected.status_code == 400, rejected.text
    assert "UPI holds" in rejected.json()["detail"]
    assert client.get("/api/transactions?kind=transfer", headers=auth).json()["total"] == 0
    # An expense may still push a pocket negative — only transfers are refused.
    spent = client.post("/api/transactions", headers=auth, json={
        "type": "expense", "amount": "2500", "description": "Big purchase",
        "category_id": food["id"], "transaction_date": f"{today}T13:00:00",
        "payment_method": "UPI",
    })
    assert spent.status_code == 201, spent.text

    invalid = client.post("/api/transactions", headers=auth, json={
        "type": "transfer", "amount": "10", "description": "Nowhere to go",
        "transaction_date": f"{today}T14:00:00",
        "payment_method": "UPI", "to_payment_method": "UPI",
    })
    assert invalid.status_code == 400
    assert "two different payment methods" in invalid.json()["detail"]
    missing = client.post("/api/transactions", headers=auth, json={
        "type": "transfer", "amount": "10", "description": "No destination",
        "transaction_date": f"{today}T14:00:00", "payment_method": "UPI",
    })
    assert missing.status_code == 400
    assert "receives this money" in missing.json()["detail"]


def test_editing_or_deleting_a_transfer_recalculates_both_pockets(client: TestClient) -> None:
    token, _ = register(client, "transfer-edit@example.com")
    auth = headers(token)
    split_wallets(client, auth, "1000", "4000")
    today = date.today().isoformat()

    def wallets() -> dict[str, int]:
        board = client.get(f"/api/dashboard/overview?month={today[:7]}", headers=auth).json()["balance_breakdown"]
        return wallets_of(board) | {"total": board["total_minor"]}

    assert wallets() == {"UPI": 400_000, "Cash": 100_000, "total": 500_000}
    created = client.post("/api/transactions", headers=auth, json={
        "type": "transfer", "amount": "1500", "description": "Withdraw to cash",
        "transaction_date": f"{today}T12:00:00",
        "payment_method": "UPI", "to_payment_method": "Cash",
    })
    assert created.status_code == 201, created.text
    transfer_id = created.json()["id"]
    assert wallets() == {"UPI": 250_000, "Cash": 250_000, "total": 500_000}

    # Raising the amount past what UPI now holds is rejected, and leaves it untouched.
    too_big = client.put(f"/api/transactions/{transfer_id}", headers=auth, json={"amount": "5000"})
    assert too_big.status_code == 400, too_big.text
    assert wallets() == {"UPI": 250_000, "Cash": 250_000, "total": 500_000}

    resized = client.put(f"/api/transactions/{transfer_id}", headers=auth, json={
        "amount": "500", "to_payment_method": "Bank Transfer",
    })
    assert resized.status_code == 200, resized.text
    assert wallets() == {"UPI": 350_000, "Cash": 100_000, "total": 500_000}

    deleted = client.delete(f"/api/transactions/{transfer_id}", headers=auth)
    assert deleted.status_code == 200, deleted.text
    assert wallets() == {"UPI": 400_000, "Cash": 100_000, "total": 500_000}


def test_transactions_can_be_filtered_to_transfers_and_to_a_pocket(client: TestClient) -> None:
    token, _ = register(client, "transfer-filters@example.com")
    auth = headers(token)
    split_wallets(client, auth, "2000", "2000")
    today = date.today().isoformat()
    categories = client.get("/api/categories", headers=auth).json()
    food = next(item for item in categories if item["name"] == "Food")
    salary = next(item for item in categories if item["name"] == "Salary")
    entries = [
        {"type": "income", "amount": "500", "description": "Pocket money", "category_id": salary["id"],
         "transaction_date": f"{today}T09:00:00", "payment_method": "Cash"},
        {"type": "expense", "amount": "200", "description": "Bus pass", "category_id": food["id"],
         "transaction_date": f"{today}T10:00:00", "payment_method": "UPI"},
        {"type": "transfer", "amount": "700", "description": "Cash out",
         "transaction_date": f"{today}T11:00:00", "payment_method": "UPI", "to_payment_method": "Cash"},
    ]
    for payload in entries:
        created = client.post("/api/transactions", headers=auth, json=payload)
        assert created.status_code == 201, created.text

    transfers = client.get("/api/transactions?kind=transfer", headers=auth).json()
    assert transfers["total"] == 1
    assert transfers["items"][0]["to_payment_method"] == "Cash"
    assert transfers["items"][0]["category_id"] is None
    # Filtering a pocket shows money that left it and money that arrived in it.
    upi = client.get("/api/transactions?payment_method=UPI", headers=auth).json()
    assert {item["type"] for item in upi["items"]} == {"expense", "transfer"}
    cash = client.get("/api/transactions?payment_method=Cash", headers=auth).json()
    assert {item["type"] for item in cash["items"]} == {"income", "transfer"}
    assert client.get("/api/transactions?kind=nonsense", headers=auth).status_code == 422


def test_dashboard_reports_cash_and_upi_wallets_even_when_empty(client: TestClient) -> None:
    token, _ = register(client, "empty-wallets@example.com")
    auth = headers(token)
    board = client.get("/api/dashboard/overview", headers=auth).json()["balance_breakdown"]
    assert [item["payment_method"] for item in board["wallets"]] == ["UPI", "Cash"]
    assert wallets_of(board) == {"UPI": 0, "Cash": 100_000}
    # The cards read the same money the full list does, so they cannot disagree.
    assert sum(item["balance_minor"] for item in board["methods"]) == board["total_minor"]


def test_balances_endpoint_is_the_same_board_the_dashboard_draws(client: TestClient) -> None:
    token, _ = register(client, "balances-route@example.com")
    auth = headers(token)
    split_wallets(client, auth, "1200", "800")
    today = date.today().isoformat()
    created = client.post("/api/transactions", headers=auth, json={
        "type": "transfer", "amount": "300", "description": "Cash out",
        "transaction_date": f"{today}T12:00:00",
        "payment_method": "UPI", "to_payment_method": "Cash",
    })
    assert created.status_code == 201, created.text

    board = client.get("/api/dashboard/balances", headers=auth)
    assert board.status_code == 200, board.text
    assert wallets_of(board.json()) == {"UPI": 50_000, "Cash": 150_000}
    assert board.json()["total_minor"] == 200_000
    overview = client.get("/api/dashboard/overview", headers=auth).json()["balance_breakdown"]
    assert board.json() == overview

