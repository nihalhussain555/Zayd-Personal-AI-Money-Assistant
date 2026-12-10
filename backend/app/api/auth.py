from typing import Any
from fastapi import APIRouter, Depends
from pymongo.database import Database

from app.database.mongo import get_database
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenPairResponse,
    UpdateProfileRequest,
    UserPublic,
)
from app.security.auth import get_current_user
from app.services.auth_service import (
    login_user,
    logout_user,
    refresh_user_session,
    register_user,
    request_password_reset,
    reset_password,
    serialize_user,
    update_user_profile,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenPairResponse, status_code=201)
def register(req: RegisterRequest, db: Database = Depends(get_database)):
    return register_user(db, req)


@router.post("/login", response_model=TokenPairResponse)
def login(req: LoginRequest, db: Database = Depends(get_database)):
    return login_user(db, req)


@router.post("/refresh", response_model=TokenPairResponse)
def refresh(req: RefreshRequest, db: Database = Depends(get_database)):
    return refresh_user_session(db, req.refresh_token)


@router.post("/logout")
def logout(
    req: LogoutRequest | None = None,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return logout_user(db, current_user, req.refresh_token if req else None)


@router.get("/me", response_model=UserPublic)
def get_me(current_user: dict[str, Any] = Depends(get_current_user)):
    return serialize_user(current_user)


@router.put("/me", response_model=UserPublic)
def update_me(
    req: UpdateProfileRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_database),
):
    return update_user_profile(db, current_user, req)


@router.post("/forgot-password")
def forgot_password(req: ForgotPasswordRequest, db: Database = Depends(get_database)):
    return request_password_reset(db, req)


@router.post("/reset-password")
def reset_password_route(req: ResetPasswordRequest, db: Database = Depends(get_database)):
    return reset_password(db, req)
