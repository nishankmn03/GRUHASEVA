"""Booking lifecycle, damage upload, status transitions, cancellation, and payment endpoints."""

from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote_plus
import uuid
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from app.config.settings import get_settings
from app.database.session import get_db
from app.models.bookings import (
    Booking,
    BookingStatusHistory,
    Payment,
    Review,
    Transaction,
)
from app.models.intelligence import DamageImage, SuspiciousActivity
from app.models.services import Service, ServiceCategory
from app.models.users import Location, ProviderProfile, User
from app.schemas.bookings import (
    BookingCancelRequest,
    BookingCreate,
    BookingOut,
    BookingRescheduleRequest,
    BookingStatusHistoryOut,
    BookingStatusUpdate,
    PaymentInitiateRequest,
    PaymentOut,
)
from app.services.audit_service import create_notification, record_audit_log
from app.services.websocket_manager import ws_manager
from app.utils.security import require_any_authenticated, require_customer

router = APIRouter(prefix="/bookings", tags=["Bookings"])
settings = get_settings()

ALLOWED_IMG_EXTS = {".png", ".jpg", ".jpeg", ".webp"}

VALID_TRANSITIONS = {
    "pending": {"confirmed", "rejected", "cancelled"},
    "confirmed": {"in_progress", "cancelled"},
    "in_progress": {"completed", "cancelled"},
    "completed": set(),
    "cancelled": set(),
    "rejected": set(),
}


def _build_location_map_url(
    service_address: str, city: str, location: Location | None = None
) -> str:
    if location and location.latitude is not None and location.longitude is not None:
        return f"https://www.google.com/maps/search/?api=1&query={location.latitude},{location.longitude}"
    address_text = ", ".join(part.strip() for part in (service_address, city) if part and part.strip())
    return f"https://www.google.com/maps/search/?api=1&query={quote_plus(address_text or 'Bengaluru')}"


def _serialize_bookings_batch(rows: list[Booking], db: Session) -> list[BookingOut]:
    if not rows:
        return []
    booking_ids = [b.id for b in rows]
    customer_ids = {b.customer_id for b in rows if b.customer_id}
    provider_ids = {b.provider_id for b in rows if b.provider_id}
    service_ids = {b.service_id for b in rows if b.service_id}
    location_ids = {b.location_id for b in rows if b.location_id}

    provs = (
        db.query(ProviderProfile).filter(ProviderProfile.id.in_(provider_ids)).all()
        if provider_ids
        else []
    )
    prov_map = {p.id: p for p in provs}
    prov_user_ids = {p.user_id for p in provs if p.user_id}
    all_user_ids = customer_ids | prov_user_ids
    user_map = (
        {u.id: u for u in db.query(User).filter(User.id.in_(all_user_ids)).all()}
        if all_user_ids
        else {}
    )
    loc_map = (
        {loc.id: loc for loc in db.query(Location).filter(Location.id.in_(location_ids)).all()}
        if location_ids
        else {}
    )

    services = (
        db.query(Service).filter(Service.id.in_(service_ids)).all()
        if service_ids
        else []
    )
    svc_map = {s.id: s for s in services}
    cat_ids = {s.category_id for s in services if s.category_id}
    cat_map = (
        {c.id: c for c in db.query(ServiceCategory).filter(ServiceCategory.id.in_(cat_ids)).all()}
        if cat_ids
        else {}
    )

    pay_map = {
        p.booking_id: p
        for p in db.query(Payment).filter(Payment.booking_id.in_(booking_ids)).all()
    }
    rev_map = {
        r.booking_id: r
        for r in db.query(Review).filter(Review.booking_id.in_(booking_ids)).all()
    }
    hist_rows = (
        db.query(BookingStatusHistory)
        .filter(BookingStatusHistory.booking_id.in_(booking_ids))
        .order_by(BookingStatusHistory.changed_at.asc())
        .all()
    )
    hist_map: dict[int, list[BookingStatusHistory]] = {}
    for h in hist_rows:
        hist_map.setdefault(h.booking_id, []).append(h)

    results: list[BookingOut] = []
    for b in rows:
        cust = user_map.get(b.customer_id)
        prov = prov_map.get(b.provider_id) if b.provider_id else None
        prov_user = user_map.get(prov.user_id) if prov else None
        svc = svc_map.get(b.service_id)
        cat = cat_map.get(svc.category_id) if svc else None
        loc = loc_map.get(b.location_id) if b.location_id else None
        pay = pay_map.get(b.id)
        rev = rev_map.get(b.id)
        hist = hist_map.get(b.id, [])
        results.append(
            BookingOut(
                id=b.id,
                booking_code=b.booking_code,
                customer_id=b.customer_id,
                customer_name=cust.full_name if cust else None,
                customer_phone=cust.phone if cust else None,
                provider_id=b.provider_id,
                provider_name=prov_user.full_name if prov_user else None,
                service_id=b.service_id,
                service_name=svc.name if svc else None,
                category_name=cat.name if cat else None,
                service_address=b.service_address,
                city=b.city,
                location_map_url=_build_location_map_url(b.service_address, b.city, loc),
                scheduled_at=b.scheduled_at,
                estimated_duration_minutes=b.estimated_duration_minutes,
                status=b.status,
                issue_description=b.issue_description,
                predicted_category=b.predicted_category,
                damage_image_path=b.damage_image_path,
                quoted_price=b.quoted_price,
                final_price=b.final_price,
                cancellation_reason=b.cancellation_reason,
                payment_status=pay.payment_status if pay else "pending",
                has_review=rev is not None,
                review_rating=rev.rating if rev else None,
                review_comment=rev.comment if rev else None,
                created_at=b.created_at,
                status_history=[BookingStatusHistoryOut.model_validate(h) for h in hist],
            )
        )
    return results


def _serialize_booking(b: Booking, db: Session) -> BookingOut:
    return _serialize_bookings_batch([b], db)[0]


@router.post("/upload-damage")
async def upload_damage_image(
    file: UploadFile = File(...),
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    if not file.filename:
        raise HTTPException(status_code=400, detail="Missing image filename")
    ext = Path(file.filename).suffix.lower()
    if ext not in ALLOWED_IMG_EXTS:
        raise HTTPException(status_code=400, detail="Only PNG, JPG, JPEG, or WEBP images allowed")
    content = await file.read()
    if len(content) > settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Image exceeds maximum upload size")

    upload_dir = Path(settings.UPLOAD_DIR) / "damage"
    upload_dir.mkdir(parents=True, exist_ok=True)
    fname = f"dmg_{current_user.id}_{uuid.uuid4().hex[:10]}{ext}"
    dest = upload_dir / fname
    dest.write_bytes(content)

    dmg = DamageImage(
        customer_id=current_user.id,
        filename=fname,
        mime_type=file.content_type or "image/jpeg",
        file_path=f"/uploads/damage/{fname}",
        image_bytes=content,
    )
    db.add(dmg)
    db.commit()
    db.refresh(dmg)

    return {
        "image_id": dmg.id,
        "image_path": f"/uploads/damage/{fname}",
        "db_image_path": f"/api/ai/damage-images/{dmg.id}",
        "filename": fname,
        "storage_backend": "database+disk" if settings.UPLOAD_STORAGE_BACKEND == "local" else settings.UPLOAD_STORAGE_BACKEND,
        "persistent": True,
    }


@router.post("", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
async def create_booking(
    payload: BookingCreate,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    svc = db.query(Service).filter(Service.id == payload.service_id, Service.is_active.is_(True)).first()
    if not svc:
        raise HTTPException(status_code=404, detail="Service not found")

    prov = None
    if payload.provider_id is not None:
        prov = db.query(ProviderProfile).filter(ProviderProfile.id == payload.provider_id).first()
        if not prov:
            raise HTTPException(status_code=404, detail="Selected provider not found")
        # Conflict check around scheduled_at
        window_start = payload.scheduled_at - timedelta(minutes=svc.estimated_duration_minutes)
        window_end = payload.scheduled_at + timedelta(minutes=svc.estimated_duration_minutes)
        conflict = (
            db.query(Booking)
            .filter(
                Booking.provider_id == prov.id,
                Booking.status.in_(["pending", "confirmed", "in_progress"]),
                Booking.scheduled_at >= window_start,
                Booking.scheduled_at <= window_end,
            )
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=409,
                detail="Selected provider already has a conflicting booking in that time window",
            )

    code = f"GS-{uuid.uuid4().hex[:8].upper()}"
    booking = Booking(
        booking_code=code,
        customer_id=current_user.id,
        provider_id=prov.id if prov else None,
        service_id=svc.id,
        location_id=payload.location_id,
        service_address=payload.service_address.strip(),
        city=payload.city.strip(),
        scheduled_at=payload.scheduled_at,
        estimated_duration_minutes=svc.estimated_duration_minutes,
        status="pending",
        issue_description=payload.issue_description,
        predicted_category=payload.predicted_category,
        damage_image_path=payload.damage_image_path,
        quoted_price=svc.base_price,
    )
    db.add(booking)
    db.flush()

    db.add(
        BookingStatusHistory(
            booking_id=booking.id,
            from_status=None,
            to_status="pending",
            changed_by_user_id=current_user.id,
            notes="Booking submitted by customer",
        )
    )
    db.add(
        Payment(
            booking_id=booking.id,
            customer_id=current_user.id,
            amount=svc.base_price,
            payment_status="pending",
        )
    )

    if prov:
        loc = (
            db.query(Location).filter(Location.id == booking.location_id).first()
            if booking.location_id
            else None
        )
        map_url = _build_location_map_url(booking.service_address, booking.city, loc)
        create_notification(
            db,
            user_id=prov.user_id,
            title="New Booking Request",
            message=(
                f"New {svc.name} booking ({code}) from {current_user.full_name}. "
                f"Location: {booking.service_address}, {booking.city} | Map: {map_url}"
            ),
            notification_type="booking",
            reference_id=booking.id,
        )

    # Lightweight velocity check for anomaly alerting (advisory only)
    recent_24h = (
        db.query(Booking)
        .filter(
            Booking.customer_id == current_user.id,
            Booking.created_at >= datetime.now(timezone.utc) - timedelta(hours=24),
        )
        .count()
    )
    if recent_24h >= 5:
        db.add(
            SuspiciousActivity(
                user_id=current_user.id,
                activity_type="high_booking_velocity",
                risk_score=0.72,
                is_flagged=True,
                details_json=f'{{"bookings_24h": {recent_24h}, "booking_code": "{code}"}}',
            )
        )

    db.commit()
    db.refresh(booking)

    if prov:
        await ws_manager.send_to_user(
            prov.user_id,
            "booking_created",
            {"booking_id": booking.id, "booking_code": code, "service": svc.name},
        )
    return _serialize_booking(booking, db)


@router.get("", response_model=list[BookingOut])
def list_bookings(
    status_filter: str | None = None,
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    query = db.query(Booking)
    if current_user.role == "customer":
        query = query.filter(Booking.customer_id == current_user.id)
    elif current_user.role == "provider":
        prov = db.query(ProviderProfile).filter(ProviderProfile.user_id == current_user.id).first()
        if not prov:
            return []
        query = query.filter(Booking.provider_id == prov.id)

    if status_filter:
        query = query.filter(Booking.status == status_filter)

    rows = query.order_by(Booking.scheduled_at.desc()).all()
    return _serialize_bookings_batch(rows, db)


@router.get("/{booking_id}", response_model=BookingOut)
def get_booking(
    booking_id: int,
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    if current_user.role == "customer" and booking.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized to view this booking")
    if current_user.role == "provider":
        prov = db.query(ProviderProfile).filter(ProviderProfile.user_id == current_user.id).first()
        if not prov or booking.provider_id != prov.id:
            raise HTTPException(status_code=403, detail="Not authorized to view this booking")

    return _serialize_booking(booking, db)


@router.put("/{booking_id}/status", response_model=BookingOut)
async def update_booking_status(
    booking_id: int,
    payload: BookingStatusUpdate,
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    if current_user.role == "customer":
        raise HTTPException(status_code=403, detail="Customers cannot update provider status")
    if current_user.role == "provider":
        prov = db.query(ProviderProfile).filter(ProviderProfile.user_id == current_user.id).first()
        if not prov or booking.provider_id != prov.id:
            raise HTTPException(status_code=403, detail="You cannot modify another provider's booking")

    allowed = VALID_TRANSITIONS.get(booking.status, set())
    if payload.status not in allowed:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot transition booking from '{booking.status}' to '{payload.status}'",
        )

    prev = booking.status
    svc = db.query(Service).filter(Service.id == booking.service_id).first()
    svc_name = svc.name if svc else "Service"

    prov = (
        db.query(ProviderProfile).filter(ProviderProfile.id == booking.provider_id).first()
        if booking.provider_id
        else None
    )
    loc = (
        db.query(Location).filter(Location.id == booking.location_id).first()
        if booking.location_id
        else None
    )
    map_url = _build_location_map_url(booking.service_address, booking.city, loc)
    cust = db.query(User).filter(User.id == booking.customer_id).first()
    cust_label = cust.full_name if cust else "Customer"
    prov_user_id = prov.user_id if prov else (current_user.id if current_user.role == "provider" else None)

    if payload.status == "rejected":
        reject_reason = (payload.notes or "").strip() or "Rejected by service provider"
        auto_cancel_reason = f"Automatically cancelled after provider rejection ({reject_reason})"
        booking.status = "cancelled"
        booking.cancellation_reason = auto_cancel_reason
        db.add(
            BookingStatusHistory(
                booking_id=booking.id,
                from_status=prev,
                to_status="rejected",
                changed_by_user_id=current_user.id,
                notes=reject_reason,
            )
        )
        db.add(
            BookingStatusHistory(
                booking_id=booking.id,
                from_status="rejected",
                to_status="cancelled",
                changed_by_user_id=current_user.id,
                notes=auto_cancel_reason,
            )
        )
        create_notification(
            db,
            user_id=booking.customer_id,
            title=f"Booking {booking.booking_code} Rejected & Cancelled",
            message=(
                f"Your {svc_name} booking ({booking.booking_code}) was rejected by the service provider "
                f"and automatically cancelled. Please select another verified provider. "
                f"Location: {booking.service_address}, {booking.city} | Map: {map_url}"
            ),
            notification_type="booking",
            reference_id=booking.id,
        )
        if prov_user_id:
            create_notification(
                db,
                user_id=prov_user_id,
                title=f"Job Rejected & Cancelled: {booking.booking_code}",
                message=(
                    f"You rejected {svc_name} ({booking.booking_code}) for {cust_label}; "
                    f"the booking has been automatically cancelled."
                ),
                notification_type="booking",
                reference_id=booking.id,
            )
    else:
        booking.status = payload.status
        if payload.final_price is not None:
            booking.final_price = payload.final_price
        elif payload.status == "completed" and booking.final_price is None:
            booking.final_price = booking.quoted_price

        if payload.status == "completed" and prov:
            prov.completed_jobs += 1

        db.add(
            BookingStatusHistory(
                booking_id=booking.id,
                from_status=prev,
                to_status=payload.status,
                changed_by_user_id=current_user.id,
                notes=payload.notes or f"Status updated to {payload.status}",
            )
        )
        create_notification(
            db,
            user_id=booking.customer_id,
            title=f"Booking {booking.booking_code} Updated",
            message=(
                f"Your booking status changed from {prev} to {payload.status}. "
                f"Location: {booking.service_address}, {booking.city} | Map: {map_url}"
            ),
            notification_type="booking",
            reference_id=booking.id,
        )
        if payload.status == "confirmed" and prov_user_id:
            create_notification(
                db,
                user_id=prov_user_id,
                title=f"Job Accepted: {booking.booking_code}",
                message=(
                    f"Customer: {cust_label} | Location: {booking.service_address}, {booking.city} | "
                    f"Map: {map_url}"
                ),
                notification_type="booking",
                reference_id=booking.id,
            )

    record_audit_log(
        db,
        current_user.id,
        "BOOKING_STATUS_UPDATED",
        "booking",
        str(booking.id),
        metadata={"from": prev, "requested": payload.status, "to": booking.status},
    )
    db.commit()
    db.refresh(booking)

    ws_payload = {
        "booking_id": booking.id,
        "booking_code": booking.booking_code,
        "status": booking.status,
        "service_address": booking.service_address,
        "city": booking.city,
        "location_map_url": map_url,
    }
    await ws_manager.send_to_user(
        booking.customer_id,
        "booking_status_updated",
        ws_payload,
    )
    if prov_user_id and prov_user_id != booking.customer_id:
        await ws_manager.send_to_user(
            prov_user_id,
            "booking_status_updated",
            ws_payload,
        )
    return _serialize_booking(booking, db)


@router.post("/{booking_id}/cancel", response_model=BookingOut)
async def cancel_booking(
    booking_id: int,
    payload: BookingCancelRequest,
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    if current_user.role == "customer" and booking.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="Cannot cancel another customer's booking")
    if current_user.role == "provider":
        raise HTTPException(status_code=403, detail="Providers use status rejection rather than cancellation")

    if "cancelled" not in VALID_TRANSITIONS.get(booking.status, set()):
        raise HTTPException(status_code=400, detail=f"Booking in '{booking.status}' status cannot be cancelled")

    prev = booking.status
    booking.status = "cancelled"
    booking.cancellation_reason = payload.reason
    db.add(
        BookingStatusHistory(
            booking_id=booking.id,
            from_status=prev,
            to_status="cancelled",
            changed_by_user_id=current_user.id,
            notes=payload.reason,
        )
    )
    if booking.provider_id:
        prov = db.query(ProviderProfile).filter(ProviderProfile.id == booking.provider_id).first()
        if prov:
            create_notification(
                db,
                user_id=prov.user_id,
                title=f"Booking {booking.booking_code} Cancelled",
                message=f"Customer cancelled booking. Reason: {payload.reason}",
                notification_type="booking",
                reference_id=booking.id,
            )
    db.commit()
    db.refresh(booking)
    return _serialize_booking(booking, db)


@router.put("/{booking_id}/reschedule", response_model=BookingOut)
async def reschedule_booking(
    booking_id: int,
    payload: BookingRescheduleRequest,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == booking_id, Booking.customer_id == current_user.id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.status not in ("pending", "confirmed"):
        raise HTTPException(status_code=400, detail=f"Booking in '{booking.status}' status cannot be rescheduled")

    if booking.provider_id:
        w_start = payload.scheduled_at - timedelta(minutes=booking.estimated_duration_minutes)
        w_end = payload.scheduled_at + timedelta(minutes=booking.estimated_duration_minutes)
        conflict = (
            db.query(Booking)
            .filter(
                Booking.id != booking.id,
                Booking.provider_id == booking.provider_id,
                Booking.status.in_(["pending", "confirmed", "in_progress"]),
                Booking.scheduled_at >= w_start,
                Booking.scheduled_at <= w_end,
            )
            .first()
        )
        if conflict:
            raise HTTPException(status_code=409, detail="Provider has a conflicting booking in the requested slot")

    old_dt = booking.scheduled_at.isoformat()
    booking.scheduled_at = payload.scheduled_at
    db.add(
        BookingStatusHistory(
            booking_id=booking.id,
            from_status=booking.status,
            to_status=booking.status,
            changed_by_user_id=current_user.id,
            notes=f"Rescheduled from {old_dt} to {payload.scheduled_at.isoformat()}" + (f" ({payload.reason})" if payload.reason else ""),
        )
    )
    if booking.provider_id:
        prov = db.query(ProviderProfile).filter(ProviderProfile.id == booking.provider_id).first()
        if prov:
            create_notification(
                db,
                user_id=prov.user_id,
                title=f"Booking {booking.booking_code} Rescheduled",
                message=f"Customer requested reschedule to {payload.scheduled_at.strftime('%Y-%m-%d %H:%M')}.",
                notification_type="booking",
                reference_id=booking.id,
            )
    db.commit()
    db.refresh(booking)
    return _serialize_booking(booking, db)


@router.post("/{booking_id}/pay", response_model=PaymentOut)
def pay_for_booking(
    booking_id: int,
    payload: PaymentInitiateRequest,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    if payload.booking_id != booking_id:
        raise HTTPException(status_code=400, detail="Mismatched booking_id")
    booking = db.query(Booking).filter(Booking.id == booking_id, Booking.customer_id == current_user.id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")

    payment = db.query(Payment).filter(Payment.booking_id == booking.id).first()
    amount = booking.final_price if booking.final_price is not None else booking.quoted_price
    if not payment:
        payment = Payment(booking_id=booking.id, customer_id=current_user.id, amount=amount)
        db.add(payment)
        db.flush()

    if payment.payment_status == "paid":
        raise HTTPException(status_code=400, detail="Booking is already paid")

    payment.amount = amount
    payment.payment_method = payload.payment_method
    payment.payment_status = "paid"
    payment.gateway_reference = f"PAY-{uuid.uuid4().hex[:10].upper()}"
    payment.paid_at = datetime.now(timezone.utc)

    platform_fee = round(amount * 0.12, 2)
    db.add(
        Transaction(
            payment_id=payment.id,
            transaction_ref=f"TXN-{uuid.uuid4().hex[:10].upper()}",
            transaction_type="charge",
            amount=amount,
            platform_fee=platform_fee,
            provider_payout=round(amount - platform_fee, 2),
            status="success",
        )
    )
    db.commit()
    db.refresh(payment)
    return payment
