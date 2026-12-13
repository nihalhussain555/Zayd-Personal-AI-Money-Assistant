from typing import Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError
from pydantic import BaseModel, EmailStr, Field, field_validator


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    timezone: str = Field(default="Asia/Kolkata", max_length=64)
    opening_balance: str | float | int = Field(default=0)

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, v: str) -> str:
        try:
            ZoneInfo(v)
        except ZoneInfoNotFoundError as exc:
            raise ValueError("Unknown IANA timezone.") from exc
        return v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=10)


class LogoutRequest(BaseModel):
    refresh_token: str | None = None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=16)
    new_password: str = Field(min_length=8, max_length=128)


class NotificationPreferences(BaseModel):
    daily_reminder: bool = True
    budget_warning: bool = True
    weekly_summary: bool = True
    monthly_summary: bool = True


class OpeningAllocationItem(BaseModel):
    """Rupee amount the account started with in one payment method."""

    payment_method: str = Field(min_length=1, max_length=40)
    amount: str | float | int = 0


class OpeningAllocation(BaseModel):
    payment_method: str
    amount_minor: int


class UpdateProfileRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=80)
    timezone: str | None = Field(default=None, max_length=64)
    currency: Literal["INR"] | None = None
    opening_balance: str | float | int | None = None
    opening_balance_allocation: list[OpeningAllocationItem] | None = Field(default=None, max_length=12)
    notification_preferences: NotificationPreferences | None = None

    @field_validator("timezone")
    @classmethod
    def validate_timezone(cls, v: str | None) -> str | None:
        if v is not None:
            try:
                ZoneInfo(v)
            except ZoneInfoNotFoundError as exc:
                raise ValueError("Unknown IANA timezone.") from exc
        return v


class UserPublic(BaseModel):
    id: str
    name: str
    email: EmailStr
    currency: str
    timezone: str
    opening_balance_minor: int
    opening_balance_allocation: list[OpeningAllocation] = Field(default_factory=list)
    notification_preferences: NotificationPreferences
    created_at: str


class TokenPairResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: UserPublic
