from typing import Any
from bson import ObjectId
from pymongo.database import Database

from app.utils.timezone import utc_now


def record_audit_log(
    db: Database,
    user_id: ObjectId | str | None,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    """Persist an audit log entry without storing secrets or tokens."""
    uid = ObjectId(user_id) if isinstance(user_id, str) and ObjectId.is_valid(user_id) else user_id
    db.audit_logs.insert_one(
        {
            "user_id": uid,
            "action": action,
            "resource_type": resource_type,
            "resource_id": resource_id,
            "details": details or {},
            "created_at": utc_now(),
        }
    )
