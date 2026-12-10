from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Literal

from pydantic import BaseModel, Field, field_validator


def _positive_amount(value: str | int | float) -> str | int | float:
    try:
        amount = Decimal(str(value))
    except InvalidOperation as exc:
        raise ValueError("Amount must be a valid monetary value.") from exc
    if not amount.is_finite() or amount <= 0:
        raise ValueError("Amount must be greater than zero.")
    return value


class BudgetCreate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    amount: str | int | float
    period: Literal["weekly", "monthly"] = "monthly"
    category_id: str | None = None
    start_date: date | None = None

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: str | int | float) -> str | int | float:
        return _positive_amount(value)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None


class BudgetUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    amount: str | int | float | None = None
    period: Literal["weekly", "monthly"] | None = None
    category_id: str | None = None
    start_date: date | None = None

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: str | int | float | None) -> str | int | float | None:
        return _positive_amount(value) if value is not None else None

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str | None) -> str | None:
        return value.strip() if value is not None else None
