"""Service categories and service catalog schemas."""

from typing import Optional
from pydantic import BaseModel, Field


class ServiceCategoryCreate(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    slug: str = Field(min_length=2, max_length=100)
    description: Optional[str] = None
    icon_name: str = Field(default="wrench", max_length=50)


class ServiceCategoryOut(BaseModel):
    id: int
    name: str
    slug: str
    description: Optional[str] = None
    icon_name: str
    is_active: bool

    model_config = {"from_attributes": True}


class ServiceCreate(BaseModel):
    category_id: int
    name: str = Field(min_length=2, max_length=150)
    slug: str = Field(min_length=2, max_length=150)
    description: Optional[str] = None
    base_price: float = Field(gt=0)
    estimated_duration_minutes: int = Field(default=60, ge=15, le=480)


class ServiceOut(BaseModel):
    id: int
    category_id: int
    category_name: Optional[str] = None
    category_slug: Optional[str] = None
    name: str
    slug: str
    description: Optional[str] = None
    base_price: float
    estimated_duration_minutes: int
    is_active: bool

    model_config = {"from_attributes": True}


class ProviderServiceAttach(BaseModel):
    service_id: int
    custom_price: float = Field(gt=0)
    custom_description: Optional[str] = None
    is_active: bool = True
