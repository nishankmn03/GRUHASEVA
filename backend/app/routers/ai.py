"""AI/ML REST endpoints integrating all 8 intelligent modules with logging & RBAC."""

import json
import time
from typing import Optional
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session
from ai_services.anomaly_detection.service import detect_activity_anomaly
from ai_services.chatbot.service import answer_chat_query
from ai_services.complaint_classifier.service import classify_complaint_text, get_complaint_metrics
from ai_services.damage_classification.service import classify_damage_image_bytes
from ai_services.demand_forecasting.service import forecast_demand
from ai_services.intelligent_scheduling.service import schedule_optimal_provider
from ai_services.predictive_maintenance.service import predict_appliance_maintenance
from ai_services.provider_recommendation.service import recommend_providers
from app.database.session import get_db
from app.models.intelligence import ChatbotConversation, RecommendationHistory, SuspiciousActivity
from app.models.maintenance import Appliance, MaintenanceRecord
from app.models.users import User
from app.schemas.ai import (
    AnomalyDetectRequest,
    AnomalyDetectResponse,
    ChatRequest,
    ChatResponse,
    ComplaintClassifyRequest,
    ComplaintClassifyResponse,
    DamageClassifyResponse,
    DemandForecastResponse,
    MaintenancePredictionItem,
    ProviderRecommendationResponse,
    ScheduleRequest,
    ScheduleResponse,
)
from app.services.audit_service import log_prediction
from app.utils.security import (
    get_optional_user,
    require_admin,
    require_any_authenticated,
)

router = APIRouter(prefix="/ai", tags=["AI & Machine Learning"])


@router.post("/classify-complaint", response_model=ComplaintClassifyResponse)
def api_classify_complaint(
    payload: ComplaintClassifyRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    t0 = time.perf_counter()
    res = classify_complaint_text(payload.text, payload.additional_info)
    latency = (time.perf_counter() - t0) * 1000
    log_prediction(
        db,
        "complaint_classifier",
        current_user.id if current_user else None,
        payload.text,
        res["predicted_category"],
        res["confidence"],
        latency,
    )
    db.commit()
    return res


@router.get("/recommend-providers", response_model=ProviderRecommendationResponse)
def api_recommend_providers(
    category_slug: Optional[str] = Query(default=None),
    city: Optional[str] = Query(default=None),
    latitude: Optional[float] = Query(default=None),
    longitude: Optional[float] = Query(default=None),
    mode: str = Query(default="ml", pattern="^(ml|rule)$"),
    limit: int = Query(default=5, ge=1, le=20),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    t0 = time.perf_counter()
    res = recommend_providers(
        db=db,
        category_slug=category_slug,
        city=city,
        customer_lat=latitude,
        customer_lon=longitude,
        mode=mode,
        limit=limit,
    )
    latency = (time.perf_counter() - t0) * 1000
    rec_ids = [r["provider_id"] for r in res["recommendations"]]
    db.add(
        RecommendationHistory(
            customer_id=current_user.id if current_user else None,
            category_slug=category_slug or "all",
            recommended_provider_ids=json.dumps(rec_ids),
            algorithm_used=res["algorithm_used"],
        )
    )
    log_prediction(
        db,
        "provider_recommendation",
        current_user.id if current_user else None,
        f"category={category_slug}, city={city}, mode={mode}",
        f"returned {len(rec_ids)} providers",
        None,
        latency,
    )
    db.commit()
    return res


@router.get("/demand-forecast", response_model=DemandForecastResponse)
def api_demand_forecast(
    category_slug: Optional[str] = Query(default=None),
    horizon_days: int = Query(default=14, ge=3, le=60),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    t0 = time.perf_counter()
    res = forecast_demand(db=db, category_slug=category_slug, horizon_days=horizon_days)
    latency = (time.perf_counter() - t0) * 1000
    log_prediction(
        db,
        "demand_forecasting",
        admin.id,
        f"category={category_slug}, horizon={horizon_days}",
        f"model={res['model_used']}",
        None,
        latency,
    )
    db.commit()
    return res


@router.post("/classify-damage", response_model=DamageClassifyResponse)
async def api_classify_damage(
    file: UploadFile = File(...),
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Uploaded file must be an image")
    img_bytes = await file.read()
    if len(img_bytes) > 10 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image size exceeds 10MB limit")

    t0 = time.perf_counter()
    try:
        res = classify_damage_image_bytes(img_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    latency = (time.perf_counter() - t0) * 1000

    log_prediction(
        db,
        "damage_classification",
        current_user.id if current_user else None,
        file.filename or "uploaded_image",
        f"{res['predicted_damage']} -> {res['suggested_service_category']}",
        res["confidence"],
        latency,
    )
    db.commit()
    return res


@router.post("/chat", response_model=ChatResponse)
def api_chat(
    payload: ChatRequest,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    res = answer_chat_query(
        query=payload.message,
        db=db,
        current_user=current_user,
        session_id=payload.session_id or "default",
        language=payload.language or "en",
    )
    db.add(
        ChatbotConversation(
            user_id=current_user.id if current_user else None,
            session_id=res["session_id"],
            user_query=payload.message,
            bot_response=res["reply"],
            retrieved_sources=json.dumps(res["sources"]),
            latency_ms=res["latency_ms"],
        )
    )
    db.commit()
    return res


@router.post("/schedule", response_model=ScheduleResponse)
def api_schedule(
    payload: ScheduleRequest,
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    t0 = time.perf_counter()
    res = schedule_optimal_provider(
        db=db,
        service_id=payload.service_id,
        preferred_date=payload.preferred_date,
        preferred_hour=payload.preferred_hour,
        city=payload.city,
        latitude=payload.latitude,
        longitude=payload.longitude,
        priority=payload.priority,
    )
    latency = (time.perf_counter() - t0) * 1000
    log_prediction(
        db,
        "intelligent_scheduling",
        current_user.id,
        f"service_id={payload.service_id}, date={payload.preferred_date}",
        f"provider={res['suggested_provider_id']}, slot={res['suggested_slot']}",
        None,
        latency,
    )
    db.commit()
    return res


@router.post("/detect-anomaly", response_model=AnomalyDetectResponse)
def api_detect_anomaly(
    payload: AnomalyDetectRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    t0 = time.perf_counter()
    res = detect_activity_anomaly(
        bookings_last_24h=payload.bookings_last_24h,
        cancellations_last_7d=payload.cancellations_last_7d,
        failed_payments_last_7d=payload.failed_payments_last_7d,
        distinct_addresses_last_24h=payload.distinct_addresses_last_24h,
        account_age_days=payload.account_age_days,
        avg_booking_value=payload.avg_booking_value,
    )
    latency = (time.perf_counter() - t0) * 1000
    if res["is_anomalous"]:
        db.add(
            SuspiciousActivity(
                user_id=payload.user_id,
                activity_type="ml_anomaly_scan",
                risk_score=res["risk_score"],
                is_flagged=True,
                details_json=json.dumps(res["indicators"]),
            )
        )
    log_prediction(
        db,
        "anomaly_detection",
        admin.id,
        f"user={payload.user_id}, b24={payload.bookings_last_24h}",
        f"risk={res['risk_score']}, level={res['risk_level']}",
        res["risk_score"],
        latency,
    )
    db.commit()
    return res


@router.get("/maintenance-prediction", response_model=list[MaintenancePredictionItem])
def api_maintenance_prediction(
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    query = db.query(Appliance)
    if current_user.role == "customer":
        query = query.filter(Appliance.customer_id == current_user.id)
    appliances = query.all()

    results = []
    for app in appliances:
        past_failures = (
            db.query(MaintenanceRecord)
            .filter(MaintenanceRecord.appliance_id == app.id, MaintenanceRecord.had_failure.is_(True))
            .count()
        )
        pred = predict_appliance_maintenance(
            appliance_type=app.appliance_type,
            installation_date=app.installation_date,
            usage_hours_per_day=app.usage_hours_per_day,
            last_serviced_date=app.last_serviced_date,
            past_failures=past_failures,
        )
        results.append(
            MaintenancePredictionItem(
                appliance_id=app.id,
                appliance_name=app.name,
                appliance_type=app.appliance_type,
                failure_risk_score=pred["failure_risk_score"],
                risk_level=pred["risk_level"],
                suggested_maintenance_date=pred["suggested_maintenance_date"],
                recommendation=pred["recommendation"],
                model_used=pred["model_used"],
            )
        )
    return results


@router.get("/evaluation-metrics")
def api_evaluation_metrics(_admin: User = Depends(require_admin)):
    """Return real offline evaluation reports generated by training pipelines."""
    from pathlib import Path
    summary_path = Path(__file__).resolve().parents[3] / "ai_services" / "evaluation_summary.json"
    if summary_path.exists():
        return json.loads(summary_path.read_text(encoding="utf-8"))
    return {"complaint_classifier": get_complaint_metrics()}
