from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class PropertyReviewCreate(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    rating: int = Field(ge=1, le=5, strict=True)
    comment: str = Field(min_length=10, max_length=2000)


class PropertyReviewRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    rating: int
    comment: str
    created_at: datetime


class PropertyReviewPage(BaseModel):
    items: list[PropertyReviewRead]
    total: int
    average_rating: float | None
    has_next: bool


class PropertyReviewSummaryRead(BaseModel):
    property_id: int
    review_count: int
    summary: str | None = None
    pros: list[str] = Field(default_factory=list)
    cons: list[str] = Field(default_factory=list)
    cached: bool = False
    status: Literal["ready", "insufficient_reviews", "unavailable"]
