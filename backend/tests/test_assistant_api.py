from collections.abc import Iterator
from datetime import date
from types import SimpleNamespace

import mongomock
import pytest
from fastapi.testclient import TestClient

from app.database.mongo import ensure_indexes, set_database_override
from app.main import create_app


@pytest.fixture()
def client() -> Iterator[TestClient]:
    db = mongomock.MongoClient().zayd_assistant_test
    ensure_indexes(db)
    set_database_override(db)
    with TestClient(create_app()) as test_client:
        yield test_client
    set_database_override(None)


def register(client: TestClient, email: str) -> dict[str, str]:
    response = client.post("/api/auth/register", json={
        "name": "Assistant Test", "email": email, "password": "secure-pass-123", "opening_balance": "1000",
    })
    assert response.status_code == 201, response.text
    token = response.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_chat_without_groq_key_fails_clearly_and_does_not_store_fake_reply(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services import assistant_service

    monkeypatch.setattr(assistant_service, "get_settings", lambda: SimpleNamespace(GROQ_API_KEY="", GROQ_MODEL="test"))
    auth = register(client, "assistant-no-key@example.com")
    conversation = client.post("/api/ai/conversations", headers=auth, json={})
    assert conversation.status_code == 201
    conversation_id = conversation.json()["id"]

    response = client.post(
        f"/api/ai/conversations/{conversation_id}/messages",
        headers=auth,
        json={"message": "Tell me a little about budgeting."},
    )
    assert response.status_code == 503
    assert "GROQ_API_KEY" in response.json()["detail"]
    messages = client.get(f"/api/ai/conversations/{conversation_id}/messages", headers=auth)
    assert messages.status_code == 200
    assert messages.json() == []


def test_transaction_preview_requires_confirmation_and_confirmation_is_idempotent(
    client: TestClient,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services import assistant_service

    auth = register(client, "assistant-confirm@example.com")
    conversation = client.post("/api/ai/conversations", headers=auth, json={})
    conversation_id = conversation.json()["id"]
    categories = client.get("/api/categories?type=expense", headers=auth).json()
    food = next(item for item in categories if item["name"] == "Food")
    monkeypatch.setattr(assistant_service, "_ask_model", lambda *args: {
        "intent": "transaction",
        "reply": "I can prepare that for you.",
        "transaction": {
            "type": "expense",
            "amount": "150.00",
            "description": "Lunch",
            "category_name": "Food",
            "date": date.today().isoformat(),
            "payment_method": "UPI",
        },
    })

    response = client.post(
        f"/api/ai/conversations/{conversation_id}/messages",
        headers=auth,
        json={"message": "I spent ₹150 on lunch."},
    )
    assert response.status_code == 200, response.text
    preview = response.json()["assistant_message"]["transaction_preview"]
    assert preview["status"] == "pending"
    assert preview["category_id"] == food["id"]
    assert client.get("/api/transactions", headers=auth).json()["total"] == 0

    payload = {"preview_id": preview["preview_id"]}
    confirmed = client.post(
        f"/api/ai/conversations/{conversation_id}/confirm",
        headers=auth,
        json=payload,
    )
    assert confirmed.status_code == 200, confirmed.text
    transaction_id = confirmed.json()["transaction"]["id"]
    repeated = client.post(
        f"/api/ai/conversations/{conversation_id}/confirm",
        headers=auth,
        json=payload,
    )
    assert repeated.status_code == 200, repeated.text
    assert repeated.json()["transaction"]["id"] == transaction_id
    assert client.get("/api/transactions", headers=auth).json()["total"] == 1
    messages = client.get(f"/api/ai/conversations/{conversation_id}/messages", headers=auth).json()
    assert messages[1]["transaction_preview"]["status"] == "confirmed"
    assert messages[0]["id"] == response.json()["user_message"]["id"]
    assert messages[1]["id"] == response.json()["assistant_message"]["id"]

    next_message = client.post(
        f"/api/ai/conversations/{conversation_id}/messages",
        headers=auth,
        json={"message": "I spent ₹150 on lunch."},
    )
    second_preview = next_message.json()["assistant_message"]["transaction_preview"]
    cancelled = client.post(
        f"/api/ai/conversations/{conversation_id}/cancel",
        headers=auth,
        json={"preview_id": second_preview["preview_id"]},
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["preview"]["status"] == "cancelled"
    assert client.get("/api/transactions", headers=auth).json()["total"] == 1


def test_conversation_history_is_scoped_to_owner(client: TestClient) -> None:
    owner_auth = register(client, "assistant-owner@example.com")
    other_auth = register(client, "assistant-other@example.com")
    conversation = client.post("/api/ai/conversations", headers=owner_auth, json={"title": "Private"})
    conversation_id = conversation.json()["id"]

    response = client.get(f"/api/ai/conversations/{conversation_id}/messages", headers=other_auth)
    assert response.status_code == 404
    assert client.delete(f"/api/ai/conversations/{conversation_id}", headers=other_auth).status_code == 404
