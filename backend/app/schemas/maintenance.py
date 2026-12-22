"""Appliance and predictive maintenance schemas."""

from datetime import date, datetime
from typing import Optional
from pydantic import BaseModel, Field


class ApplianceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    appliance_type: str = Field(min_length=2, max_length=80)
    brand: Optional[str] = Field(default=None, max_length=80)
    model_number: Optional[str] = Field(default=None, max_length=80)
    installation_date: date
    usage_hours_per_day: float = Field(default=4.0, gt=0, le=24)
    last_serviced_date: Optional[date] = None


class ApplianceOut(ApplianceCreate):
    id: int
    customer_id: int
    condition_status: str

    model_config = {"from_attributes": True}


class MaintenanceRecordCreate(BaseModel):
    appliance_id: Optional[int] = None
    booking_id: Optional[int] = None
    service_type: str = Field(min_length=2, max_length=100)
    performed_date: date
    technician_notes: Optional[str] = None
    cost: float = Field(default=0.0, ge=0)
    had_failure: bool = False


class MaintenanceRecordOut(MaintenanceRecordCreate):
    id: int
    customer_id: int
    created_at: datetime

    model_config = {"from_attributes": True}


class MaintenanceReminderOut(BaseModel):
    id: int
    appliance_id: int
    customer_id: int
    suggested_date: date
    risk_level: str
    risk_score: float
    recommendation_text: str
    is_dismissed: bool
    is_completed: bool

    model_config = {"from_attributes": True}
