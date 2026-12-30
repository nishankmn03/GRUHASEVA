"""Request and response schemas for all 8 AI/ML modules."""

from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ComplaintClassifyRequest(BaseModel):
    text: str = Field(min_length=3, max_length=2000)
    additional_info: Optional[str] = Field(default=None, max_length=500)


class ComplaintClassifyResponse(BaseModel):
    predicted_category: str
    category_slug: str
    confidence: float
    requires_manual_selection: bool
    top_predictions: List[Dict[str, Any]]
    model_used: str


class ProviderRecommendationOut(BaseModel):
    provider_id: int
    provider_name: str
    business_name: Optional[str] = None
    city: str
    average_rating: float
    total_reviews: int
    completed_jobs: int
    base_hourly_rate: float
    estimated_distance_km: Optional[float] = None
    score: float
    ranking_factors: Dict[str, Any]


class ProviderRecommendationResponse(BaseModel):
    category: str
    algorithm_used: str
    recommendations: List[ProviderRecommendationOut]


class DemandForecastResponse(BaseModel):
    category: Optional[str] = None
    horizon_days: int
    model_used: str
    historical_points: List[Dict[str, Any]]
    forecast_points: List[Dict[str, Any]]
    metrics: Dict[str, Any]


class DamageClassifyResponse(BaseModel):
    predicted_damage: str
    suggested_service_category: str
    category_slug: str
    confidence: float
    requires_manual_selection: bool
    is_valid_damage_image: bool = True
    warning: Optional[str] = None
    probabilities: List[Dict[str, Any]]
    disclaimer: str
    model_used: str
    image_id: Optional[int] = None
    image_path: Optional[str] = None


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1500)
    session_id: Optional[str] = Field(default="default", max_length=64)
    language: Optional[str] = Field(default="en", pattern="^(en|kn)$")


class ChatResponse(BaseModel):
    session_id: str
    reply: str
    intent: str
    sources: List[str]
    grounded_data: Optional[Dict[str, Any]] = None
    latency_ms: float


class ScheduleRequest(BaseModel):
    service_id: int
    preferred_date: str  # YYYY-MM-DD
    preferred_hour: int = Field(default=10, ge=7, le=20)
    city: str = Field(default="Bengaluru")
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    priority: int = Field(default=1, ge=1, le=5)


class ScheduleResponse(BaseModel):
    algorithm_used: str
    suggested_provider_id: Optional[int] = None
    suggested_provider_name: Optional[str] = None
    suggested_slot: str
    estimated_duration_minutes: int
    estimated_travel_km: Optional[float] = None
    conflict_count: int
    provider_confirmation_required: bool = True
    alternatives: List[Dict[str, Any]] = []


class AnomalyDetectRequest(BaseModel):
    user_id: Optional[int] = None
    bookings_last_24h: int = Field(default=1, ge=0)
    cancellations_last_7d: int = Field(default=0, ge=0)
    failed_payments_last_7d: int = Field(default=0, ge=0)
    distinct_addresses_last_24h: int = Field(default=1, ge=0)
    account_age_days: int = Field(default=30, ge=0)
    avg_booking_value: float = Field(default=500.0, ge=0)


class AnomalyDetectResponse(BaseModel):
    risk_score: float
    is_anomalous: bool
    risk_level: str
    indicators: List[str]
    algorithm_used: str
    advisory_note: str


class MaintenancePredictionItem(BaseModel):
    appliance_id: int
    appliance_name: str
    appliance_type: str
    failure_risk_score: float
    risk_level: str
    suggested_maintenance_date: str
    recommendation: str
    model_used: str
