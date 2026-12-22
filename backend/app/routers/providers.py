"""Service provider discovery, profile, availability, verification, and dashboard endpoints."""

from datetime import time
from pathlib import Path
from typing import Optional
import uuid
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.config.settings import get_settings
from app.database.session import get_db
from app.models.bookings import Booking, Payment, Review, Transaction
from app.models.services import ProviderAvailability, ProviderService, Service, ServiceCategory
from app.models.users import ProviderProfile, ProviderVerification, User
from app.schemas.services import ProviderServiceAttach
from app.schemas.users import (
    ProviderAvailabilityOut,
    ProviderAvailabilitySlot,
    ProviderOut,
    ProviderProfileUpdate,
    ProviderRegisterRequest,
    ProviderVerificationSubmit,
)
from app.services.audit_service import record_audit_log
from app.utils.security import create_access_token, hash_password, require_provider

router = APIRouter(prefix="/providers", tags=["Providers"])
settings = get_settings()

ALLOWED_DOC_EXTS = {".png", ".jpg", ".jpeg", ".pdf"}


def _serialize_provider(prov: ProviderProfile, user: User, db: Session) -> ProviderOut:
    svc_rows = (
        db.query(ProviderService, Service, ServiceCategory)
        .join(Service, ProviderService.service_id == Service.id)
        .join(ServiceCategory, Service.category_id == ServiceCategory.id)
        .filter(ProviderService.provider_id == prov.id, ProviderService.is_active.is_(True))
        .all()
    )
    services_list = [
        {
            "service_id": s.id,
            "service_name": s.name,
            "category_name": cat.name,
            "category_slug": cat.slug,
            "custom_price": ps.custom_price,
            "estimated_duration_minutes": s.estimated_duration_minutes,
        }
        for ps, s, cat in svc_rows
    ]
    return ProviderOut(
        id=prov.id,
        user_id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        business_name=prov.business_name,
        bio=prov.bio,
        skills_summary=prov.skills_summary,
        years_experience=prov.years_experience,
        base_hourly_rate=prov.base_hourly_rate,
        city=prov.city,
        service_radius_km=prov.service_radius_km,
        latitude=prov.latitude,
        longitude=prov.longitude,
        verification_status=prov.verification_status,
        is_available=prov.is_available,
        average_rating=prov.average_rating,
        total_reviews=prov.total_reviews,
        completed_jobs=prov.completed_jobs,
        cancellation_rate=prov.cancellation_rate,
        services=services_list,
    )


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register_provider(payload: ProviderRegisterRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email.lower()).first():
        raise HTTPException(status_code=400, detail="Email is already registered")

    user = User(
        email=payload.email.lower(),
        phone=payload.phone,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role="provider",
        is_active=True,
        is_verified=False,
    )
    db.add(user)
    db.flush()

    prov = ProviderProfile(
        user_id=user.id,
        business_name=payload.business_name or f"{payload.full_name.strip()} Services",
        bio=payload.bio,
        skills_summary=payload.skills_summary,
        years_experience=payload.years_experience,
        base_hourly_rate=payload.base_hourly_rate,
        city=payload.city,
        service_radius_km=payload.service_radius_km,
        verification_status="pending",
    )
    db.add(prov)
    db.flush()

    for day in range(6):
        db.add(
            ProviderAvailability(
                provider_id=prov.id,
                day_of_week=day,
                start_time=time(9, 0),
                end_time=time(18, 0),
                is_available=True,
            )
        )
    record_audit_log(db, user.id, "PROVIDER_REGISTERED", "provider", str(prov.id))
    db.commit()
    db.refresh(user)
    db.refresh(prov)

    token = create_access_token(user.id, user.role, user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "provider": _serialize_provider(prov, user, db),
    }


@router.get("", response_model=list[ProviderOut])
def list_providers(
    category_slug: Optional[str] = Query(default=None),
    city: Optional[str] = Query(default=None),
    min_rating: Optional[float] = Query(default=None, ge=0, le=5),
    verified_only: bool = Query(default=False),
    available_only: bool = Query(default=False),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(ProviderProfile, User).join(User, ProviderProfile.user_id == User.id).filter(
        User.is_active.is_(True)
    )
    if city:
        query = query.filter(ProviderProfile.city.ilike(f"%{city.strip()}%"))
    if min_rating is not None:
        query = query.filter(ProviderProfile.average_rating >= min_rating)
    if verified_only:
        query = query.filter(ProviderProfile.verification_status == "approved")
    if available_only:
        query = query.filter(ProviderProfile.is_available.is_(True))
    if search:
        pat = f"%{search.strip()}%"
        query = query.filter(
            (User.full_name.ilike(pat))
            | (ProviderProfile.business_name.ilike(pat))
            | (ProviderProfile.skills_summary.ilike(pat))
        )

    rows = query.order_by(ProviderProfile.average_rating.desc()).all()
    results = []
    for prov, user in rows:
        serialized = _serialize_provider(prov, user, db)
        if category_slug:
            if not any(s["category_slug"] == category_slug for s in serialized.services):
                continue
        results.append(serialized)
    return results


@router.put("/profile", response_model=ProviderOut)
def update_provider_profile(
    payload: ProviderProfileUpdate,
    current_user: User = Depends(require_provider),
    db: Session = Depends(get_db),
):
    prov = db.query(ProviderProfile).filter(ProviderProfile.user_id == current_user.id).first()
    if not prov:
        raise HTTPException(status_code=404, detail="Provider profile not found")

    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone
    for field in (
        "business_name",
        "bio",
        "skills_summary",
        "years_experience",
        "base_hourly_rate",
        "city",
        "service_radius_km",
        "is_available",
        "latitude",
        "longitude",
    ):
        val = getattr(payload, field)
        if val is not None:
            setattr(prov, field, val)

    db.commit()
    db.refresh(prov)
    return _serialize_provider(prov, current_user, db)


@router.get("/availability", response_model=list[ProviderAvailabilityOut])
def get_own_availability(
    current_user: User = Depends(require_provider), db: Session = Depends(get_db)
):
    prov = db.query(ProviderProfile).filter(ProviderProfile.user_id == current_user.id).first()
    if not prov:
        raise HTTPException(status_code=404, detail="Provider profile not found")
    return (
        db.query(ProviderAvailability)
        .filter(ProviderAvailability.provider_id == prov.id)
        .order_by(ProviderAvailability.day_of_week.asc())
        .all()
    )


@router.put("/availability", response_model=list[ProviderAvailabilityOut])
def update_own_availability(
    slots: list[ProviderAvailabilitySlot],
    current_user: User = Depends(require_provider),
    db: Session = Depends(get_db),
):
    prov = db.query(ProviderProfile).filter(ProviderProfile.user_id == current_user.id).first()
    if not prov:
        raise HTTPException(status_code=404, detail="Provider profile not found")

    for slot in slots:
        if slot.end_time <= slot.start_time:
            raise HTTPException(status_code=400, detail="end_time must be after start_time")
        existing = (
            db.query(ProviderAvailability)
            .filter(
                ProviderAvailability.provider_id == prov.id,
                ProviderAvailability.day_of_week == slot.day_of_week,
            )
            .first()
        )
        if existing:
            existing.start_time = slot.start_time
            existing.end_time = slot.end_time
            existing.is_available = slot.is_available
        else:
            db.add(
                ProviderAvailability(
                    provider_id=prov.id,
                    day_of_week=slot.day_of_week,
                    start_time=slot.start_time,
                    end_time=slot.end_time,
                    is_available=slot.is_available,
                )
            )
    db.commit()
    return (
        db.query(ProviderAvailability)
        .filter(ProviderAvailability.provider_id == prov.id)
        .order_by(ProviderAvailability.day_of_week.asc())
        .all()
    )


@router.post("/services")
def attach_provider_service(
    payload: ProviderServiceAttach,
    current_user: User = Depends(require_provider),
    db: Session = Depends(get_db),
):
    prov = db.query(ProviderProfile).filter(ProviderProfile.user_id == current_user.id).first()
    if not prov:
        raise HTTPException(status_code=404, detail="Provider profile not found")
    svc = db.query(Service).filter(Service.id == payload.service_id).first()
    if not svc:
        raise HTTPException(status_code=404, detail="Service not found")

    existing = (
        db.query(ProviderService)
        .filter(
            ProviderService.provider_id == prov.id,
            ProviderService.service_id == payload.service_id,
        )
        .first()
    )
    if existing:
        existing.custom_price = payload.custom_price
        existing.custom_description = payload.custom_description
        existing.is_active = payload.is_active
    else:
        db.add(ProviderService(provider_id=prov.id, **payload.model_dump()))
    db.commit()
    return {"message": "Provider service configuration saved"}


@router.post("/verification")
async def submit_verification(
    document_type: str,
    document_number_masked: str,
    file: Optional[UploadFile] = File(default=None),
    current_user: User = Depends(require_provider),
    db: Session = Depends(get_db),
):
    prov = db.query(ProviderProfile).filter(ProviderProfile.user_id == current_user.id).first()
    if not prov:
        raise HTTPException(status_code=404, detail="Provider profile not found")

    saved_path = None
    if file is not None and file.filename:
        ext = Path(file.filename).suffix.lower()
        if ext not in ALLOWED_DOC_EXTS:
            raise HTTPException(status_code=400, detail="Unsupported document file type")
        content = await file.read()
        if len(content) > settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024:
            raise HTTPException(status_code=400, detail="File exceeds maximum upload size")
        upload_dir = Path(settings.UPLOAD_DIR) / "verifications"
        upload_dir.mkdir(parents=True, exist_ok=True)
        dest = upload_dir / f"prov_{prov.id}_{uuid.uuid4().hex[:8]}{ext}"
        dest.write_bytes(content)
        saved_path = str(dest)

    ver = ProviderVerification(
        provider_id=prov.id,
        document_type=document_type,
        document_number_masked=document_number_masked,
        document_file_path=saved_path,
        status="pending",
    )
    prov.verification_status = "pending"
    db.add(ver)
    db.commit()
    db.refresh(ver)
    return {"id": ver.id, "status": ver.status, "document_type": ver.document_type}


@router.get("/me/dashboard")
def get_provider_dashboard(
    current_user: User = Depends(require_provider), db: Session = Depends(get_db)
):
    prov = db.query(ProviderProfile).filter(ProviderProfile.user_id == current_user.id).first()
    if not prov:
        raise HTTPException(status_code=404, detail="Provider profile not found")

    bookings = db.query(Booking).filter(Booking.provider_id == prov.id).all()
    total_bookings = len(bookings)
    completed = sum(1 for b in bookings if b.status == "completed")
    pending = sum(1 for b in bookings if b.status == "pending")
    confirmed = sum(1 for b in bookings if b.status == "confirmed")

    earnings = (
        db.query(func.coalesce(func.sum(Transaction.provider_payout), 0.0))
        .join(Payment, Transaction.payment_id == Payment.id)
        .join(Booking, Payment.booking_id == Booking.id)
        .filter(Booking.provider_id == prov.id, Transaction.status == "success")
        .scalar()
    )
    reviews = (
        db.query(Review)
        .filter(Review.provider_id == prov.id)
        .order_by(Review.created_at.desc())
        .limit(10)
        .all()
    )

    return {
        "profile": _serialize_provider(prov, current_user, db),
        "metrics": {
            "total_bookings": total_bookings,
            "completed_bookings": completed,
            "pending_requests": pending,
            "upcoming_confirmed": confirmed,
            "total_earnings_inr": round(float(earnings or 0.0), 2),
            "completion_rate": round((completed / total_bookings) * 100, 1) if total_bookings else 0.0,
        },
        "recent_reviews": [
            {"id": r.id, "rating": r.rating, "comment": r.comment, "created_at": r.created_at}
            for r in reviews
        ],
    }


@router.get("/{provider_id}/availability", response_model=list[ProviderAvailabilityOut])
def get_provider_availability_public(provider_id: int, db: Session = Depends(get_db)):
    return (
        db.query(ProviderAvailability)
        .filter(ProviderAvailability.provider_id == provider_id)
        .order_by(ProviderAvailability.day_of_week.asc())
        .all()
    )


@router.get("/{provider_id}", response_model=ProviderOut)
def get_provider_detail(provider_id: int, db: Session = Depends(get_db)):
    row = (
        db.query(ProviderProfile, User)
        .join(User, ProviderProfile.user_id == User.id)
        .filter(ProviderProfile.id == provider_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Provider not found")
    prov, user = row
    return _serialize_provider(prov, user, db)
