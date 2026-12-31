from pydantic import BaseModel, ConfigDict, Field

from app.schemas.property_listing import PropertySearch


class AISearchRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    query: str = Field(min_length=3, max_length=300)


class AISearchResponse(BaseModel):
    filters: PropertySearch
    applied_summary: str
