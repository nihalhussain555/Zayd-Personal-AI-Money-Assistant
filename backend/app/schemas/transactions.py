from typing import Literal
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


class TransactionCreate(BaseModel):
    type: Literal["expense", "income"]
    amount: str | int | float
    description: str = Field(min_length=1, max_length=160)
    category_id: str
    transaction_date: str
    payment_method: str = Field(default="Other", max_length=40)
    notes: str | None = Field(default=None, max_length=1000)
    tags: list[str] = Field(default_factory=list, max_length=20)
    idempotency_key: str | None = Field(default=None, max_length=128)
    status: Literal["confirmed", "pending"] = "confirmed"

    @field_validator("description", "payment_method")
    @classmethod
    def strip_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank.")
        return value

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: str | int | float) -> str | int | float:
        return _positive_amount(value)

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, values: list[str]) -> list[str]:
        return list(dict.fromkeys(tag.strip()[:40] for tag in values if tag.strip()))


class TransactionUpdate(BaseModel):
    amount: str | int | float | None = None
    type: Literal["expense", "income"] | None = None
    description: str | None = Field(default=None, min_length=1, max_length=160)
    category_id: str | None = None
    transaction_date: str | None = None
    payment_method: str | None = Field(default=None, max_length=40)
    notes: str | None = Field(default=None, max_length=1000)
    tags: list[str] | None = Field(default=None, max_length=20)
    status: Literal["confirmed", "pending"] | None = None

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, value: str | int | float | None) -> str | int | float | None:
        return _positive_amount(value) if value is not None else None
