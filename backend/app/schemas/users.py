"""Customer, provider, verification, and location schemas."""

from datetime import datetime, time
from typing import List, Optional
from pydantic import BaseModel, Field


class CustomerProfileOut(BaseModel):
    id: int
    user_id: int
    full_name: str
    email: str
    phone: Optional[str] = None
    default_address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    postal_code: Optional[str] = None
    preferred_language: str = "en"
    emergency_contact: Optional[str] = None


class CustomerProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=20)
    default_address: Optional[str] = None
    city: Optional[str] = Field(default=None, max_length=100)
    state: Optional[str] = Field(default=None, max_length=100)
    postal_code: Optional[str] = Field(default=None, max_length=20)
    preferred_language: Optional[str] = Field(default=None, max_length=20)
    emergency_contact: Optional[str] = Field(default=None, max_length=30)


class LocationCreate(BaseModel):
    label: str = Field(default="Home", max_length=60)
    address_line1: str = Field(min_length=3, max_length=255)
    address_line2: Optional[str] = Field(default=None, max_length=255)
    city: str = Field(min_length=2, max_length=100)
    state: str = Field(default="Karnataka", max_length=100)
    postal_code: str = Field(min_length=4, max_length=20)
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    is_default: bool = False
    location_consent: bool = False


class LocationOut(LocationCreate):
    id: int
    user_id: int

    model_config = {"from_attributes": True}


class ProviderRegisterRequest(BaseModel):
    email: str
    password: str = Field(min_length=8, max_length=128)
    full_name: str = Field(min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=20)
    business_name: Optional[str] = Field(default=None, max_length=150)
    bio: Optional[str] = None
    skills_summary: Optional[str] = None
    years_experience: int = Field(default=1, ge=0, le=60)
    base_hourly_rate: float = Field(default=350.0, gt=0)
    city: str = Field(default="Bengaluru", max_length=100)
    service_radius_km: float = Field(default=15.0, gt=0, le=100)


class ProviderProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=20)
    business_name: Optional[str] = Field(default=None, max_length=150)
    bio: Optional[str] = None
    skills_summary: Optional[str] = None
    years_experience: Optional[int] = Field(default=None, ge=0, le=60)
    base_hourly_rate: Optional[float] = Field(default=None, gt=0)
    city: Optional[str] = Field(default=None, max_length=100)
    service_radius_km: Optional[float] = Field(default=None, gt=0, le=100)
    is_available: Optional[bool] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class ProviderAvailabilitySlot(BaseModel):
    day_of_week: int = Field(ge=0, le=6)
    start_time: time
    end_time: time
    is_available: bool = True


class ProviderAvailabilityOut(ProviderAvailabilitySlot):
    id: int
    provider_id: int

    model_config = {"from_attributes": True}


class ProviderVerificationSubmit(BaseModel):
    document_type: str = Field(min_length=2, max_length=50)
    document_number_masked: str = Field(min_length=4, max_length=64)


class ProviderVerificationDecision(BaseModel):
    status: str = Field(pattern="^(approved|rejected)$")
    review_notes: Optional[str] = None


class ProviderOut(BaseModel):
    id: int
    user_id: int
    full_name: str
    email: str
    phone: Optional[str] = None
    business_name: Optional[str] = None
    bio: Optional[str] = None
    skills_summary: Optional[str] = None
    years_experience: int
    base_hourly_rate: float
    city: str
    service_radius_km: float
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    verification_status: str
    is_available: bool
    average_rating: float
    total_reviews: int
    completed_jobs: int
    cancellation_rate: float
    services: List[dict] = []
