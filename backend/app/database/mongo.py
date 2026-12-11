from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.database import Database

from app.config import get_settings

_client: MongoClient | None = None
_db: Database | None = None
_db_override: Database | None = None


def set_database_override(db: Database | None) -> None:
    """Allow tests to inject an isolated database instance."""
    global _db_override, _db
    _db_override = db
    _db = None


def has_database_override() -> bool:
    """True while tests run against an injected in-memory database."""
    return _db_override is not None


def get_mongo_client() -> MongoClient:
    """One pooled client for the whole process (created lazily, never per request)."""
    global _client
    if _client is None:
        settings = get_settings()
        _client = MongoClient(
            settings.MONGODB_URI,
            appname="zayd-api",
            serverSelectionTimeoutMS=settings.MONGO_SERVER_SELECTION_TIMEOUT_MS,
            connectTimeoutMS=settings.MONGO_CONNECT_TIMEOUT_MS,
            socketTimeoutMS=settings.MONGO_SOCKET_TIMEOUT_MS,
            maxPoolSize=settings.MONGO_MAX_POOL_SIZE,
            minPoolSize=settings.MONGO_MIN_POOL_SIZE,
            retryWrites=True,
            uuidRepresentation="standard",
        )
    return _client


def get_database() -> Database:
    global _db
    if _db_override is not None:
        return _db_override
    if _db is None:
        settings = get_settings()
        _db = get_mongo_client()[settings.DATABASE_NAME]
    return _db


def close_mongo_client() -> None:
    """Release the pool on shutdown so a restarting dyno never leaves sockets behind."""
    global _client, _db
    if _client is not None:
        _client.close()
    _client = None
    _db = None


def ensure_indexes(db: Database | None = None) -> None:
    """Create all required MongoDB indexes idempotently."""
    target_db = db or get_database()

    # 1. users
    target_db.users.create_index([("email", ASCENDING)], unique=True)
    # Password reset looks the digest up directly; without this it scans every user.
    target_db.users.create_index(
        [("reset_token_hash", ASCENDING)],
        unique=True,
        partialFilterExpression={"reset_token_hash": {"$type": "string"}},
    )

    # 2. transactions
    target_db.transactions.create_index([("user_id", ASCENDING), ("transaction_date", DESCENDING)])
    # Hot path for every summary query: confirmed transactions inside a date window.
    target_db.transactions.create_index(
        [("user_id", ASCENDING), ("status", ASCENDING), ("transaction_date", DESCENDING)]
    )
    target_db.transactions.create_index([("user_id", ASCENDING), ("category_id", ASCENDING)])
    target_db.transactions.create_index([("user_id", ASCENDING), ("type", ASCENDING)])
    target_db.transactions.create_index([("user_id", ASCENDING), ("status", ASCENDING)])
    target_db.transactions.create_index(
        [("user_id", ASCENDING), ("idempotency_key", ASCENDING)],
        unique=True,
        partialFilterExpression={"idempotency_key": {"$type": "string"}},
    )

    # 3. categories
    target_db.categories.create_index([("user_id", ASCENDING), ("type", ASCENDING)])

    # 4. budgets
    target_db.budgets.create_index([("user_id", ASCENDING), ("start_date", ASCENDING), ("end_date", ASCENDING)])
    target_db.budgets.create_index([("user_id", ASCENDING), ("category_id", ASCENDING)])

    # 5. savings_goals
    target_db.savings_goals.create_index([("user_id", ASCENDING), ("status", ASCENDING)])

    # 6. recurring_rules
    target_db.recurring_rules.create_index([("user_id", ASCENDING), ("next_due_date", ASCENDING), ("status", ASCENDING)])

    # 7. chat_sessions
    target_db.chat_sessions.create_index([("user_id", ASCENDING), ("updated_at", DESCENDING)])

    # 8. chat_messages
    target_db.chat_messages.create_index([("user_id", ASCENDING), ("session_id", ASCENDING), ("created_at", ASCENDING)])

    # 9. notifications
    target_db.notifications.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
    target_db.notifications.create_index(
        [("user_id", ASCENDING), ("dedupe_key", ASCENDING)],
        unique=True,
        partialFilterExpression={"dedupe_key": {"$type": "string"}},
    )

    # 10. audit_logs
    target_db.audit_logs.create_index([("user_id", ASCENDING), ("created_at", DESCENDING)])
