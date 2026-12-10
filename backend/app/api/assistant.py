from typing import Any

from fastapi import APIRouter, Depends, status
from pymongo.database import Database

from app.database.mongo import get_database
from app.schemas.assistant import AssistantMessageCreate, ConversationCreate, TransactionPreviewConfirmation
from app.security.auth import get_current_user
from app.services.assistant_service import (
    cancel_transaction_preview,
    confirm_transaction_preview,
    create_conversation,
    delete_conversation,
    list_conversations,
    list_messages,
    send_message,
)

router = APIRouter(prefix="/api/ai", tags=["AI assistant"])


@router.get("/conversations")
def conversations(user: dict[str, Any] = Depends(get_current_user), db: Database = Depends(get_database)):
    return list_conversations(db, user["_id"])


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
def create(
    req: ConversationCreate,
    user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return create_conversation(db, user["_id"], req.title)


@router.get("/conversations/{conversation_id}/messages")
def messages(
    conversation_id: str,
    user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return list_messages(db, user["_id"], conversation_id)


@router.post("/conversations/{conversation_id}/messages")
def send(
    conversation_id: str,
    req: AssistantMessageCreate,
    user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return send_message(db, user, conversation_id, req)


@router.post("/conversations/{conversation_id}/confirm")
def confirm(
    conversation_id: str,
    req: TransactionPreviewConfirmation,
    user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return confirm_transaction_preview(db, user, conversation_id, req)


@router.post("/conversations/{conversation_id}/cancel")
def cancel(
    conversation_id: str,
    req: TransactionPreviewConfirmation,
    user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return cancel_transaction_preview(db, user, conversation_id, req)


@router.delete("/conversations/{conversation_id}")
def remove(
    conversation_id: str,
    user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return delete_conversation(db, user["_id"], conversation_id)
