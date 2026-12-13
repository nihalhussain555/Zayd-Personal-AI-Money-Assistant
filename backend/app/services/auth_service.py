from datetime import timedelta
import secrets
from typing import Any

from bson import ObjectId
from fastapi import HTTPException, status
from pymongo.database import Database

from app.config import get_settings
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    NotificationPreferences,
    OpeningAllocation,
    OpeningAllocationItem,
    RegisterRequest,
    ResetPasswordRequest,
    TokenPairResponse,
    UpdateProfileRequest,
    UserPublic,
)
from app.security.auth import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.services.audit_service import record_audit_log
from app.services.category_service import seed_default_categories
from app.services.transaction_service import opening_balance_allocation
from app.utils.money import to_minor_units
from app.utils.timezone import ensure_utc, utc_now


def serialize_user(user: dict[str, Any]) -> UserPublic:
    prefs = user.get("notification_preferences") or {}
    return UserPublic(
        id=str(user["_id"]),
        name=user["name"],
        email=user["email"],
        currency=user.get("currency", "INR"),
        timezone=user.get("timezone", "Asia/Kolkata"),
        opening_balance_minor=int(user.get("opening_balance_minor", 0)),
        opening_balance_allocation=[
            OpeningAllocation(**item) for item in opening_balance_allocation(user)
        ],
        notification_preferences=NotificationPreferences(**prefs),
        created_at=ensure_utc(user["created_at"]).isoformat(),
    )


def register_user(db: Database, req: RegisterRequest) -> TokenPairResponse:
    email = req.email.lower().strip()
    if db.users.find_one({"email": email}):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    try:
        opening_minor = to_minor_units(req.opening_balance)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Invalid opening balance.") from exc

    now = utc_now()
    user_doc = {
        "name": req.name.strip(),
        "email": email,
        "password_hash": hash_password(req.password),
        "currency": "INR",
        "timezone": req.timezone,
        "opening_balance_minor": opening_minor,
        "notification_preferences": NotificationPreferences().model_dump(),
        "push_subscriptions": [],
        "token_version": 0,
        "revoked_refresh_jtis": [],
        "created_at": now,
        "updated_at": now,
    }
    res = db.users.insert_one(user_doc)
    user_doc["_id"] = res.inserted_id

    seed_default_categories(db, user_doc["_id"])
    record_audit_log(db, user_doc["_id"], "user.register", "user", str(user_doc["_id"]))

    access_token = create_access_token(str(user_doc["_id"]), 0)
    refresh_token, _ = create_refresh_token(str(user_doc["_id"]), 0)
    return TokenPairResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=serialize_user(user_doc),
    )


def login_user(db: Database, req: LoginRequest) -> TokenPairResponse:
    email = req.email.lower().strip()
    user = db.users.find_one({"email": email})
    if not user or not verify_password(req.password, user.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    tv = int(user.get("token_version", 0))
    access_token = create_access_token(str(user["_id"]), tv)
    refresh_token, _ = create_refresh_token(str(user["_id"]), tv)
    record_audit_log(db, user["_id"], "user.login", "user", str(user["_id"]))
    return TokenPairResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        user=serialize_user(user),
    )


def refresh_user_session(db: Database, refresh_token: str) -> TokenPairResponse:
    payload = decode_token(refresh_token, expected_type="refresh")
    user_id = payload["sub"]
    jti = payload.get("jti", "")
    if not ObjectId.is_valid(user_id):
        raise HTTPException(status_code=401, detail="Invalid refresh token.")

    user = db.users.find_one({"_id": ObjectId(user_id)})
    if not user:
        raise HTTPException(status_code=401, detail="User not found.")

    tv = int(user.get("token_version", 0))
    if int(payload.get("tv", -1)) != tv:
        raise HTTPException(status_code=401, detail="Session expired. Please log in again.")

    if jti and jti in (user.get("revoked_refresh_jtis") or []):
        raise HTTPException(status_code=401, detail="Refresh token has been revoked.")

    # Rotate refresh token by revoking old jti
    if jti:
        db.users.update_one(
            {"_id": user["_id"]},
            {"$push": {"revoked_refresh_jtis": {"$each": [jti], "$slice": -50}}},
        )

    new_access = create_access_token(str(user["_id"]), tv)
    new_refresh, _ = create_refresh_token(str(user["_id"]), tv)
    return TokenPairResponse(
        access_token=new_access,
        refresh_token=new_refresh,
        user=serialize_user(user),
    )


def logout_user(db: Database, user: dict[str, Any], refresh_token: str | None = None) -> dict[str, str]:
    updates: dict[str, Any] = {"$inc": {"token_version": 1}, "$set": {"updated_at": utc_now()}}
    if refresh_token:
        try:
            payload = decode_token(refresh_token, expected_type="refresh")
            jti = payload.get("jti")
            if jti:
                updates["$push"] = {"revoked_refresh_jtis": {"$each": [jti], "$slice": -50}}
        except HTTPException:
            pass
    db.users.update_one({"_id": user["_id"]}, updates)
    record_audit_log(db, user["_id"], "user.logout", "user", str(user["_id"]))
    return {"message": "Logged out successfully."}


def _stored_allocation(items: list[OpeningAllocationItem], opening_minor: int) -> dict[str, int]:
    """Payment-method -> paise split of the opening balance.

    A split may not hand out more money than the account starts with; assigning less is
    allowed and the remainder is reported as unassigned.
    """
    allocation: dict[str, int] = {}
    for item in items:
        name = item.payment_method.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Every opening balance row needs a payment method.")
        try:
            amount = to_minor_units(item.amount)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=f"Invalid opening balance amount for {name}.") from exc
        allocation[name] = allocation.get(name, 0) + amount
    allocation = {name: amount for name, amount in allocation.items() if amount}
    assigned = sum(allocation.values())
    over_budget = assigned > opening_minor if opening_minor >= 0 else assigned < opening_minor
    if over_budget:
        raise HTTPException(
            status_code=400,
            detail="Your opening balance split adds up to more than the opening balance itself.",
        )
    return allocation


def update_user_profile(db: Database, user: dict[str, Any], req: UpdateProfileRequest) -> UserPublic:
    updates: dict[str, Any] = {"updated_at": utc_now()}
    if req.name is not None:
        updates["name"] = req.name.strip()
    if req.timezone is not None:
        updates["timezone"] = req.timezone
    if req.currency is not None:
        updates["currency"] = req.currency
    if req.opening_balance is not None:
        try:
            updates["opening_balance_minor"] = to_minor_units(req.opening_balance)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="Invalid opening balance.") from exc
    if req.opening_balance_allocation is not None:
        effective_opening = int(updates.get(
            "opening_balance_minor", user.get("opening_balance_minor") or 0,
        ))
        updates["opening_balance_allocation"] = _stored_allocation(
            req.opening_balance_allocation, effective_opening,
        )
    elif "opening_balance_minor" in updates:
        # Cash is the residual pocket, so editing the total never strands money in a method.
        stored = {
            str(name): int(amount)
            for name, amount in (user.get("opening_balance_allocation") or {}).items()
            if isinstance(amount, (int, float)) and int(amount)
        }
        if stored:
            difference = int(updates["opening_balance_minor"]) - sum(stored.values())
            if difference:
                stored["Cash"] = stored.get("Cash", 0) + difference
            updates["opening_balance_allocation"] = {name: amount for name, amount in stored.items() if amount}
    if req.notification_preferences is not None:
        updates["notification_preferences"] = req.notification_preferences.model_dump()

    db.users.update_one({"_id": user["_id"]}, {"$set": updates})
    updated = db.users.find_one({"_id": user["_id"]})
    record_audit_log(db, user["_id"], "user.profile_update", "user", str(user["_id"]))
    return serialize_user(updated)


def request_password_reset(db: Database, req: ForgotPasswordRequest) -> dict[str, Any]:
    email = req.email.lower().strip()
    user = db.users.find_one({"email": email})
    response: dict[str, Any] = {
        "message": "If an account exists for this email, password reset instructions have been generated."
    }
    if not user:
        return response

    raw_token = secrets.token_urlsafe(32)
    expires_at = utc_now() + timedelta(minutes=30)
    db.users.update_one(
        {"_id": user["_id"]},
        {
            "$set": {
                "reset_token_hash": hash_token(raw_token),
                "reset_token_expires_at": expires_at,
                "updated_at": utc_now(),
            }
        },
    )
    record_audit_log(db, user["_id"], "user.password_reset_requested", "user", str(user["_id"]))

    # Expose token only in explicit development/test environments, never in production
    settings = get_settings()
    if settings.ENVIRONMENT in ("development", "test"):
        response["dev_reset_token"] = raw_token
    return response


def reset_password(db: Database, req: ResetPasswordRequest) -> dict[str, str]:
    token_digest = hash_token(req.token)
    now = utc_now()
    user = db.users.find_one({"reset_token_hash": token_digest})
    if not user:
        raise HTTPException(status_code=400, detail="Invalid or expired password reset token.")

    expires_at = user.get("reset_token_expires_at")
    if not expires_at or ensure_utc(expires_at) < now:
        raise HTTPException(status_code=400, detail="Password reset token has expired.")

    db.users.update_one(
        {"_id": user["_id"]},
        {
            "$set": {
                "password_hash": hash_password(req.new_password),
                "updated_at": now,
            },
            "$inc": {"token_version": 1},
            "$unset": {"reset_token_hash": "", "reset_token_expires_at": ""},
        },
    )
    record_audit_log(db, user["_id"], "user.password_reset_completed", "user", str(user["_id"]))
    return {"message": "Password reset successful. Please log in with your new password."}
