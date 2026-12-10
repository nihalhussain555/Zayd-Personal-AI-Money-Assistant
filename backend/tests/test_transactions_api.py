from collections.abc import Iterator

import mongomock
import pytest
from fastapi.testclient import TestClient

from app.database.mongo import ensure_indexes, set_database_override
from app.main import create_app


@pytest.fixture()
def client() -> Iterator[TestClient]:
    db = mongomock.MongoClient().zayd_test
    ensure_indexes(db)
    set_database_override(db)
    with TestClient(create_app()) as test_client:
        yield test_client
    set_database_override(None)


def register(client: TestClient, email: str, name: str = "Test User", opening_balance: str = "1000") -> tuple[str, str]:
    response = client.post("/api/auth/register", json={
        "name": name, "email": email, "password": "secure-pass-123", "opening_balance": opening_balance,
    })
    assert response.status_code == 201, response.text
    data = response.json()
    return data["access_token"], data["user"]["id"]


def auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_create_idempotent_expense_and_daily_balance(client: TestClient) -> None:
    token, _ = register(client, "one@example.com")
    headers = auth(token)
    categories = client.get("/api/categories?type=expense", headers=headers).json()
    food = next(category for category in categories if category["name"] == "Food")
    payload = {
        "type": "expense", "amount": "150.00", "description": "Lunch",
        "category_id": food["id"], "transaction_date": "2026-12-10T12:15:00",
        "payment_method": "UPI", "idempotency_key": "offline-draft-1",
    }

    first = client.post("/api/transactions", json=payload, headers=headers)
    second = client.post("/api/transactions", json=payload, headers=headers)
    assert first.status_code == 201, first.text
    assert second.status_code == 201, second.text
    assert first.json()["id"] == second.json()["id"]
    assert first.json()["amount_minor"] == 15_000

    summary = client.get("/api/dashboard/daily?day=2026-12-10", headers=headers)
    assert summary.status_code == 200, summary.text
    assert summary.json() == {
        "date": "2026-12-10", "income_minor": 0, "expenses_minor": 15_000,
        "net_minor": -15_000, "closing_balance_minor": 85_000, "transaction_count": 1,
    }


def test_transaction_isolation_and_soft_delete(client: TestClient) -> None:
    first_token, _ = register(client, "owner@example.com")
    other_token, _ = register(client, "other@example.com", "Other User", "0")
    headers = auth(first_token)
    category = next(c for c in client.get("/api/categories?type=income", headers=headers).json() if c["name"] == "Pocket Money")
    response = client.post("/api/transactions", headers=headers, json={
        "type": "income", "amount": "250", "description": "Pocket money",
        "category_id": category["id"], "transaction_date": "2026-12-10T09:00:00",
    })
    assert response.status_code == 201, response.text
    transaction_id = response.json()["id"]

    denied = client.get(f"/api/transactions/{transaction_id}", headers=auth(other_token))
    assert denied.status_code == 404
    removed = client.delete(f"/api/transactions/{transaction_id}", headers=headers)
    assert removed.status_code == 200
    assert client.get("/api/transactions", headers=headers).json()["total"] == 0
