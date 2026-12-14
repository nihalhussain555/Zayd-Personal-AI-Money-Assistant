from collections.abc import Iterator
from datetime import date
from types import SimpleNamespace
from typing import Any
import json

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


class FakeChat:
    """Stands in for Groq's chat.completions surface with per-model outcomes."""

    def __init__(self, outcomes: dict[str, object]) -> None:
        self.outcomes = outcomes
        self.called: list[str] = []

    def create(self, **kwargs: Any) -> Any:
        model = kwargs["model"]
        self.called.append(model)
        outcome = self.outcomes[model]
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


def _groq_error(kind: type[Exception], status_code: int, message: str = "") -> Exception:
    import httpx

    request = httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions")
    response = httpx.Response(status_code, request=request)
    return kind(message or f"groq {status_code}", response=response, body=None)


def _completion(content: str) -> SimpleNamespace:
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))])


def _stub_settings(monkeypatch: pytest.MonkeyPatch, model: str) -> None:
    from app.services import assistant_service

    monkeypatch.setattr(assistant_service, "get_settings", lambda: SimpleNamespace(
        GROQ_API_KEY="gsk_test_key", GROQ_MODEL=model, GROQ_TIMEOUT_SECONDS=12.0,
    ))


def _ask(client: TestClient, auth: dict[str, str], message: str) -> tuple[str, int, str]:
    conversation = client.post("/api/ai/conversations", headers=auth, json={})
    conversation_id = conversation.json()["id"]
    response = client.post(
        f"/api/ai/conversations/{conversation_id}/messages", headers=auth, json={"message": message},
    )
    detail = "" if response.status_code == 200 else str(response.json().get("detail"))
    return conversation_id, response.status_code, detail


def test_retired_model_falls_back_and_answers_the_user(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services import assistant_service

    auth = register(client, "assistant-fallback@example.com")
    _stub_settings(monkeypatch, "llama-3.3-70b-versatile")
    fake = FakeChat({
        "llama-3.3-70b-versatile": _groq_error(assistant_service.NotFoundError, 404),
        assistant_service.GROQ_FALLBACK_MODELS[0]: _completion(json.dumps({
            "intent": "chat", "reply": "Tell me what you spent and I will prepare a preview.",
            "transaction": None,
        })),
    })
    monkeypatch.setattr(assistant_service, "Groq", lambda **kwargs: SimpleNamespace(chat=SimpleNamespace(completions=fake)))

    _, code, detail = _ask(client, auth, "What should I do about my budget?")
    assert code == 200, detail
    assert fake.called[:2] == ["llama-3.3-70b-versatile", assistant_service.GROQ_FALLBACK_MODELS[0]]


def test_every_model_being_unavailable_names_the_configured_model(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services import assistant_service

    auth = register(client, "assistant-all-missing@example.com")
    _stub_settings(monkeypatch, "removed-model")
    outcomes = {name: _groq_error(assistant_service.NotFoundError, 404)
                for name in assistant_service._model_candidates("removed-model")}
    fake = FakeChat(outcomes)
    monkeypatch.setattr(assistant_service, "Groq", lambda **kwargs: SimpleNamespace(chat=SimpleNamespace(completions=fake)))

    conversation_id, code, detail = _ask(client, auth, "Hello there")
    assert code == 503
    assert "removed-model" in detail and "GROQ_MODEL" in detail
    assert len(fake.called) == len(outcomes)
    # A failed model call must not fake an assistant reply.
    assert client.get(f"/api/ai/conversations/{conversation_id}/messages", headers=auth).json() == []


def test_rejected_api_key_is_reported_as_a_server_configuration_problem(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services import assistant_service

    auth = register(client, "assistant-bad-key@example.com")
    _stub_settings(monkeypatch, "some-model")
    fake = FakeChat({"some-model": _groq_error(assistant_service.AuthenticationError, 401)})
    monkeypatch.setattr(assistant_service, "Groq", lambda **kwargs: SimpleNamespace(chat=SimpleNamespace(completions=fake)))

    _, code, detail = _ask(client, auth, "Hello there")
    assert code == 503
    assert "GROQ_API_KEY" in detail


def test_rate_limit_asks_for_a_retry_rather_than_blaming_the_network(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services import assistant_service

    auth = register(client, "assistant-rate-limited@example.com")
    _stub_settings(monkeypatch, "some-model")
    fake = FakeChat({"some-model": _groq_error(assistant_service.RateLimitError, 429)})
    monkeypatch.setattr(assistant_service, "Groq", lambda **kwargs: SimpleNamespace(chat=SimpleNamespace(completions=fake)))

    _, code, detail = _ask(client, auth, "Hello there")
    assert code == 429
    assert "rate limit" in detail.lower()


def test_json_rejection_from_groq_reaches_the_next_model(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services import assistant_service

    auth = register(client, "assistant-json-retry@example.com")
    _stub_settings(monkeypatch, "first-model")
    fake = FakeChat({
        "first-model": _groq_error(
            assistant_service.BadRequestError, 400,
            "Failed to validate JSON. Please adjust your prompt.",
        ),
        assistant_service.GROQ_FALLBACK_MODELS[0]: _completion(json.dumps({
            "intent": "chat", "reply": "Rent usually sits near 30% of take-home pay.", "transaction": None,
        })),
    })
    monkeypatch.setattr(assistant_service, "Groq", lambda **kwargs: SimpleNamespace(chat=SimpleNamespace(completions=fake)))

    _, code, detail = _ask(client, auth, "how much of my salary should go to rent?")
    assert code == 200, detail
    assert fake.called == ["first-model", assistant_service.GROQ_FALLBACK_MODELS[0]]


def test_preview_tolerates_model_wording_but_still_asks_for_real_gaps(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    from app.services import assistant_service

    auth = register(client, "assistant-fuzzy@example.com")
    conversation_id = client.post("/api/ai/conversations", headers=auth, json={}).json()["id"]
    url = f"/api/ai/conversations/{conversation_id}/messages"
    monkeypatch.setattr(assistant_service, "_ask_model", lambda *args: {
        "intent": "transaction",
        "reply": "Working on it.",
        "transaction": {
            "type": "expense",
            "amount": "₹1,200",
            "short_description": "Monthly recharge",
            "category_name": "Groceries and snacks",
            "date": date.today().isoformat(),
            "payment_method": "Paytm",
        },
    })

    near_miss = client.post(url, headers=auth, json={"message": "I spent ₹1,200 on groceries"}).json()
    preview = near_miss["assistant_message"]["transaction_preview"]
    assert preview["amount_minor"] == 120_000
    assert preview["description"] == "Monthly recharge"
    assert preview["category_name"] == "Groceries"
    # An unknown payment method must not be stored as free text.
    assert preview["payment_method"] == "Other"

    monkeypatch.setattr(assistant_service, "_ask_model", lambda *args: {
        "intent": "transaction",
        "reply": "Logged.",
        "transaction": {
            "type": "income", "amount": "5000", "description": "Side project",
            "category_name": "Consulting", "date": date.today().isoformat(), "payment_method": "UPI",
        },
    })
    unmatched = client.post(url, headers=auth, json={"message": "earned 5000"})
    assert unmatched.status_code == 200, unmatched.text
    reply = unmatched.json()["assistant_message"]["content"]
    assert "the category" in reply
    assert "Salary" in reply
    assert unmatched.json()["assistant_message"]["transaction_preview"] is None
    assert client.get("/api/transactions", headers=auth).json()["total"] == 0

    monkeypatch.setattr(assistant_service, "_ask_model", lambda *args: {
        "intent": "transaction",
        "reply": "Logged.",
        "transaction": {
            "type": "expense", "amount": "80", "description": "Bus pass",
            "category_name": "Transportation", "date": "yesterday", "payment_method": "Cash",
        },
    })
    bad_date = client.post(url, headers=auth, json={"message": "bus pass 80 cash yesterday"})
    assert bad_date.status_code == 200
    date_reply = bad_date.json()["assistant_message"]["content"]
    assert "not a date I can use" in date_reply, date_reply
    assert bad_date.json()["assistant_message"]["transaction_preview"] is None


def _give_pockets(client: TestClient, auth: dict[str, str], cash: str, upi: str) -> None:
    """Hold the account's opening balance partly in cash and partly in UPI."""
    response = client.put("/api/auth/me", headers=auth, json={
        "opening_balance": "1500",
        "opening_balance_allocation": [
            {"payment_method": "Cash", "amount": cash},
            {"payment_method": "UPI", "amount": upi},
        ],
    })
    assert response.status_code == 200, response.text


def _pockets(client: TestClient, auth: dict[str, str]) -> tuple[dict[str, int], int]:
    board = client.get("/api/dashboard/balances", headers=auth).json()
    return (
        {item["payment_method"]: item["balance_minor"] for item in board["wallets"]},
        board["total_minor"],
    )


def _transfer_preview(client: TestClient, monkeypatch: pytest.MonkeyPatch, auth: dict[str, str], message: str, amount: str) -> dict[str, Any]:
    from app.services import assistant_service

    conversation_id = client.post("/api/ai/conversations", headers=auth, json={}).json()["id"]
    monkeypatch.setattr(assistant_service, "_ask_model", lambda *args: {
        "intent": "transaction",
        "reply": "I can prepare that for you.",
        "transaction": {
            "type": "transfer", "amount": amount, "description": "For the week",
            "category_name": None, "date": date.today().isoformat(),
            "payment_method": "UPI", "to_payment_method": "Cash",
        },
    })
    response = client.post(
        f"/api/ai/conversations/{conversation_id}/messages", headers=auth, json={"message": message},
    )
    assert response.status_code == 200, response.text
    message_payload = response.json()["assistant_message"]
    return {
        "conversation_id": conversation_id,
        "preview": message_payload["transaction_preview"],
        "reply": message_payload["content"],
    }


def test_ai_transfer_asks_for_no_category_and_leaves_the_total_alone(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    auth = register(client, "assistant-transfer@example.com")
    _give_pockets(client, auth, cash="500", upi="1000")
    # The sentence names a balance, so answering it with a balance report would be wrong.
    asked = _transfer_preview(client, monkeypatch, auth, "move ₹400 from my UPI balance to cash", "400.00")
    preview = asked["preview"]
    assert preview is not None, asked["reply"]
    assert preview["type"] == "transfer"
    assert preview["category_id"] is None and preview["category_name"] is None
    assert (preview["payment_method"], preview["to_payment_method"]) == ("UPI", "Cash")

    confirmed = client.post(
        f"/api/ai/conversations/{asked['conversation_id']}/confirm",
        headers=auth,
        json={"preview_id": preview["preview_id"]},
    )
    assert confirmed.status_code == 200, confirmed.text
    # ₹400 changed pocket, so neither wallet keeps its own figure but the total never moved.
    assert _pockets(client, auth) == ({"UPI": 60_000, "Cash": 90_000}, 150_000)
    overview = client.get("/api/dashboard/overview", headers=auth).json()
    assert overview["income_minor"] == 0 and overview["expenses_minor"] == 0


def test_ai_transfer_cannot_empty_a_pocket_and_stays_open_to_fix(
    client: TestClient, monkeypatch: pytest.MonkeyPatch,
) -> None:
    auth = register(client, "assistant-poor-transfer@example.com")
    _give_pockets(client, auth, cash="500", upi="1000")
    asked = _transfer_preview(client, monkeypatch, auth, "transfer ₹9000 from UPI to cash", "9000.00")
    preview = asked["preview"]
    assert preview is not None, asked["reply"]

    refused = client.post(
        f"/api/ai/conversations/{asked['conversation_id']}/confirm",
        headers=auth,
        json={"preview_id": preview["preview_id"]},
    )
    assert refused.status_code == 400, refused.text
    assert "UPI holds" in refused.json()["detail"]
    assert client.get("/api/transactions", headers=auth).json()["total"] == 0
    assert _pockets(client, auth) == ({"UPI": 100_000, "Cash": 50_000}, 150_000)
    # Reverting to pending lets the user correct the amount instead of losing the preview.
    messages = client.get(f"/api/ai/conversations/{asked['conversation_id']}/messages", headers=auth).json()
    assert messages[1]["transaction_preview"]["status"] == "pending"
