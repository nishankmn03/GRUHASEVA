"""Booking, status update, cancellation, review, and payment schemas."""

from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, Field


class BookingCreate(BaseModel):
    service_id: int
    provider_id: Optional[int] = None
    location_id: Optional[int] = None
    service_address: str = Field(min_length=5, max_length=500)
    city: str = Field(default="Bengaluru", max_length=100)
    scheduled_at: datetime
    issue_description: Optional[str] = None
    predicted_category: Optional[str] = None
    damage_image_path: Optional[str] = None


class BookingStatusUpdate(BaseModel):
    status: str = Field(pattern="^(confirmed|in_progress|completed|rejected)$")
    notes: Optional[str] = None
    final_price: Optional[float] = Field(default=None, gt=0)


class BookingCancelRequest(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


class BookingRescheduleRequest(BaseModel):
    scheduled_at: datetime
    reason: Optional[str] = Field(default=None, max_length=300)


class BookingStatusHistoryOut(BaseModel):
    id: int
    from_status: Optional[str] = None
    to_status: str
    notes: Optional[str] = None
    changed_at: datetime

    model_config = {"from_attributes": True}


class BookingOut(BaseModel):
    id: int
    booking_code: str
    customer_id: int
    customer_name: Optional[str] = None
    customer_phone: Optional[str] = None
    provider_id: Optional[int] = None
    provider_name: Optional[str] = None
    service_id: int
    service_name: Optional[str] = None
    category_name: Optional[str] = None
    service_address: str
    city: str
    location_map_url: Optional[str] = None
    scheduled_at: datetime
    estimated_duration_minutes: int
    status: str
    issue_description: Optional[str] = None
    predicted_category: Optional[str] = None
    damage_image_path: Optional[str] = None
    quoted_price: float
    final_price: Optional[float] = None
    cancellation_reason: Optional[str] = None
    payment_status: Optional[str] = None
    has_review: bool = False
    review_rating: Optional[int] = None
    review_comment: Optional[str] = None
    created_at: datetime
    status_history: List[BookingStatusHistoryOut] = []


class ReviewCreate(BaseModel):
    booking_id: int
    rating: int = Field(ge=1, le=5)
    comment: Optional[str] = Field(default=None, max_length=1000)


class ReviewOut(BaseModel):
    id: int
    booking_id: int
    customer_id: int
    customer_name: Optional[str] = None
    provider_id: int
    rating: int
    comment: Optional[str] = None
    created_at: datetime


class PaymentInitiateRequest(BaseModel):
    booking_id: int
    payment_method: str = Field(default="upi", pattern="^(upi|card_token|netbanking|wallet|cash)$")


class PaymentOut(BaseModel):
    id: int
    booking_id: int
    amount: float
    currency: str
    payment_method: str
    payment_status: str
    gateway_reference: Optional[str] = None
    paid_at: Optional[datetime] = None

    model_config = {"from_attributes": True}
