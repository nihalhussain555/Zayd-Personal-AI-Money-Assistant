from typing import Literal
from pydantic import BaseModel, Field, field_validator


class CategoryCreate(BaseModel):
    name: str = Field(min_length=1, max_length=50)
    type: Literal["expense", "income"]
    icon: str = Field(default="shapes", max_length=40)
    color: str = Field(default="#64748B", pattern=r"^#[0-9A-Fa-f]{6}$")

    @field_validator("name", "icon")
    @classmethod
    def strip_fields(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("This field cannot be blank.")
        return value


class CategoryUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=50)
    icon: str | None = Field(default=None, max_length=40)
    color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")


class CategoryDelete(BaseModel):
    reassign_to_category_id: str | None = None
