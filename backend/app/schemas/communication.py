"""Notifications, messaging, and complaint schemas."""

from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class NotificationOut(BaseModel):
    id: int
    title: str
    message: str
    notification_type: str
    reference_id: Optional[int] = None
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ConversationCreate(BaseModel):
    booking_id: Optional[int] = None
    provider_id: Optional[int] = None
    provider_user_id: Optional[int] = None
    customer_id: Optional[int] = None


class MessageCreate(BaseModel):
    content: str = Field(min_length=1, max_length=2000)


class MessageOut(BaseModel):
    id: int
    conversation_id: int
    sender_id: int
    sender_name: Optional[str] = None
    content: str
    is_read: bool
    created_at: datetime


class ComplaintCreate(BaseModel):
    booking_id: Optional[int] = None
    service_name: Optional[str] = Field(default=None, max_length=150)
    counterparty_name: Optional[str] = Field(default=None, max_length=150)
    complaint_text: str = Field(min_length=5, max_length=2000)
    selected_category: Optional[str] = None
    severity: str = Field(default="medium", pattern="^(low|medium|high|critical)$")


class ComplaintOut(BaseModel):
    id: int
    customer_id: int
    submitter_name: Optional[str] = None
    submitter_email: Optional[str] = None
    submitter_role: Optional[str] = None
    booking_id: Optional[int] = None
    booking_code: Optional[str] = None
    service_name: Optional[str] = None
    counterparty_name: Optional[str] = None
    complaint_text: str
    predicted_category: Optional[str] = None
    confidence_score: Optional[float] = None
    selected_category: Optional[str] = None
    severity: str
    status: str
    admin_resolution_notes: Optional[str] = None
    created_at: datetime

    model_config = {"from_attributes": True}
