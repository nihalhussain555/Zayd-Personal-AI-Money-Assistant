from datetime import date
from decimal import Decimal, InvalidOperation

from pydantic import BaseModel, Field, field_validator


def _positive_amount(value: str | int | float) -> str | int | float:
    try:
        amount = Decimal(str(value))
    except InvalidOperation as exc:
        raise ValueError("Amount must be a valid monetary value.") from exc
    if not amount.is_finite() or amount <= 0:
        raise ValueError("Amount must be greater than zero.")
    return value


class SavingsGoalCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    target_amount: str | int | float
    target_date: date | None = None
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name cannot be blank.")
        return value

    @field_validator("target_amount")
    @classmethod
    def validate_amount(cls, value: str | int | float) -> str | int | float:
        return _positive_amount(value)


class SavingsGoalUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    target_amount: str | int | float | None = None
    target_date: date | None = None
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Name cannot be blank.")
        return value

    @field_validator("target_amount")
    @classmethod
    def validate_amount(cls, value: str | int | float | None) -> str | int | float | None:
        return _positive_amount(value) if value is not None else None


class SavingsContributionCreate(BaseModel):
    amount: str | int | float
    contribution_date: date | None = None
    note: str | None = Field(default=None, max_length=300)

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: str | int | float) -> str | int | float:
        return _positive_amount(value)
