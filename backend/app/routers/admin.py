"""Administrator dashboard, provider verification, analytics, anomaly, and audit log endpoints."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.bookings import Booking, Payment, Transaction
from app.models.communication import Complaint
from app.models.intelligence import (
    AuditLog,
    ModelVersion,
    PredictionLog,
    SuspiciousActivity,
)
from app.models.services import Service, ServiceCategory
from app.models.users import ProviderProfile, ProviderVerification, User
from app.schemas.users import ProviderVerificationDecision
from app.services.audit_service import create_notification, record_audit_log
from app.services.websocket_manager import ws_manager
from app.utils.security import require_admin

router = APIRouter(prefix="/admin", tags=["Administration"])


class UserStatusUpdate(BaseModel):
    is_active: bool


class AnomalyReviewUpdate(BaseModel):
    review_status: str


class ComplaintResolutionUpdate(BaseModel):
    status: str
    admin_resolution_notes: str


@router.get("/dashboard")
def admin_dashboard(
    _admin: User = Depends(require_admin), db: Session = Depends(get_db)
):
    total_users = db.query(User).count()
    total_customers = db.query(User).filter(User.role == "customer").count()
    total_providers = db.query(ProviderProfile).count()
    pending_verifications = (
        db.query(ProviderProfile).filter(ProviderProfile.verification_status == "pending").count()
    )
    total_bookings = db.query(Booking).count()
    completed_bookings = db.query(Booking).filter(Booking.status == "completed").count()
    total_revenue = (
        db.query(func.coalesce(func.sum(Payment.amount), 0.0))
        .filter(Payment.payment_status == "paid")
        .scalar()
    )
    platform_fees = (
        db.query(func.coalesce(func.sum(Transaction.platform_fee), 0.0))
        .filter(Transaction.status == "success")
        .scalar()
    )
    open_anomalies = (
        db.query(SuspiciousActivity)
        .filter(SuspiciousActivity.review_status == "open", SuspiciousActivity.is_flagged.is_(True))
        .count()
    )
    open_complaints = db.query(Complaint).filter(Complaint.status == "open").count()

    return {
        "total_users": total_users,
        "total_customers": total_customers,
        "total_providers": total_providers,
        "pending_verifications": pending_verifications,
        "total_bookings": total_bookings,
        "completed_bookings": completed_bookings,
        "gross_revenue_inr": round(float(total_revenue or 0.0), 2),
        "platform_fees_inr": round(float(platform_fees or 0.0), 2),
        "open_anomalies": open_anomalies,
        "open_complaints": open_complaints,
    }


@router.get("/users")
def list_all_users(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    users = db.query(User).order_by(User.created_at.desc()).all()
    return [
        {
            "id": u.id,
            "email": u.email,
            "full_name": u.full_name,
            "phone": u.phone,
            "role": u.role,
            "is_active": u.is_active,
            "is_verified": u.is_verified,
            "created_at": u.created_at,
        }
        for u in users
    ]


@router.put("/users/{user_id}/status")
def toggle_user_status(
    user_id: int,
    payload: UserStatusUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="Cannot deactivate your own admin account")
    user.is_active = payload.is_active
    record_audit_log(
        db, admin.id, "USER_STATUS_CHANGED", "user", str(user_id), metadata={"is_active": payload.is_active}
    )
    db.commit()
    return {"id": user.id, "is_active": user.is_active}


@router.get("/providers")
def list_all_providers(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = (
        db.query(ProviderProfile, User)
        .join(User, ProviderProfile.user_id == User.id)
        .order_by(ProviderProfile.created_at.desc())
        .all()
    )
    provider_ids = [p.id for p, _ in rows]
    ver_map: dict[int, ProviderVerification] = {}
    if provider_ids:
        for v in (
            db.query(ProviderVerification)
            .filter(ProviderVerification.provider_id.in_(provider_ids))
            .order_by(ProviderVerification.created_at.desc())
            .all()
        ):
            if v.provider_id not in ver_map:
                ver_map[v.provider_id] = v

    result = []
    for p, u in rows:
        latest_ver = ver_map.get(p.id)
        result.append(
            {
                "provider_id": p.id,
                "user_id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "business_name": p.business_name,
                "city": p.city,
                "verification_status": p.verification_status,
                "average_rating": p.average_rating,
                "completed_jobs": p.completed_jobs,
                "document_type": latest_ver.document_type if latest_ver else None,
                "document_number_masked": latest_ver.document_number_masked if latest_ver else None,
            }
        )
    return result


@router.put("/providers/{provider_id}/verification")
def verify_provider(
    provider_id: int,
    payload: ProviderVerificationDecision,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    prov = db.query(ProviderProfile).filter(ProviderProfile.id == provider_id).first()
    if not prov:
        raise HTTPException(status_code=404, detail="Provider not found")
    user = db.query(User).filter(User.id == prov.user_id).first()

    prov.verification_status = payload.status
    if user:
        user.is_verified = payload.status == "approved"

    latest_ver = (
        db.query(ProviderVerification)
        .filter(ProviderVerification.provider_id == prov.id)
        .order_by(ProviderVerification.created_at.desc())
        .first()
    )
    if latest_ver:
        latest_ver.status = payload.status
        latest_ver.reviewed_by_admin_id = admin.id
        latest_ver.review_notes = payload.review_notes
        latest_ver.reviewed_at = datetime.now(timezone.utc)

    create_notification(
        db,
        user_id=prov.user_id,
        title=f"Verification {payload.status.title()}",
        message=payload.review_notes or f"Your provider verification status is now {payload.status}.",
        notification_type="verification",
        reference_id=prov.id,
    )
    record_audit_log(
        db,
        admin.id,
        "PROVIDER_VERIFICATION_DECISION",
        "provider",
        str(prov.id),
        metadata={"status": payload.status},
    )
    db.commit()
    return {"provider_id": prov.id, "verification_status": prov.verification_status}


@router.get("/bookings")
def admin_list_bookings(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(Booking).order_by(Booking.created_at.desc()).limit(200).all()
    if not rows:
        return []
    cust_ids = {b.customer_id for b in rows if b.customer_id}
    svc_ids = {b.service_id for b in rows if b.service_id}
    user_map = (
        {u.id: u for u in db.query(User).filter(User.id.in_(cust_ids)).all()}
        if cust_ids
        else {}
    )
    svc_map = (
        {s.id: s for s in db.query(Service).filter(Service.id.in_(svc_ids)).all()}
        if svc_ids
        else {}
    )
    out = []
    for b in rows:
        cust = user_map.get(b.customer_id)
        svc = svc_map.get(b.service_id)
        out.append(
            {
                "id": b.id,
                "booking_code": b.booking_code,
                "customer_name": cust.full_name if cust else None,
                "provider_id": b.provider_id,
                "service_name": svc.name if svc else None,
                "city": b.city,
                "scheduled_at": b.scheduled_at,
                "status": b.status,
                "quoted_price": b.quoted_price,
                "final_price": b.final_price,
            }
        )
    return out


@router.get("/analytics")
def admin_analytics(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    by_category = (
        db.query(ServiceCategory.name, func.count(Booking.id), func.coalesce(func.sum(Booking.quoted_price), 0.0))
        .join(Service, Service.category_id == ServiceCategory.id)
        .join(Booking, Booking.service_id == Service.id)
        .group_by(ServiceCategory.name)
        .all()
    )
    by_status = (
        db.query(Booking.status, func.count(Booking.id))
        .group_by(Booking.status)
        .all()
    )
    top_providers = (
        db.query(User.full_name, ProviderProfile.average_rating, ProviderProfile.completed_jobs)
        .join(User, ProviderProfile.user_id == User.id)
        .order_by(ProviderProfile.completed_jobs.desc())
        .limit(8)
        .all()
    )
    return {
        "bookings_by_category": [
            {"category": name, "count": cnt, "value_inr": round(float(val), 2)}
            for name, cnt, val in by_category
        ],
        "bookings_by_status": [{"status": st, "count": cnt} for st, cnt in by_status],
        "top_providers": [
            {"name": n, "rating": r, "completed_jobs": jobs}
            for n, r, jobs in top_providers
        ],
    }


@router.get("/suspicious-activities")
def list_suspicious_activities(
    _admin: User = Depends(require_admin), db: Session = Depends(get_db)
):
    return (
        db.query(SuspiciousActivity)
        .order_by(SuspiciousActivity.created_at.desc())
        .limit(100)
        .all()
    )


@router.put("/suspicious-activities/{activity_id}")
def update_suspicious_activity(
    activity_id: int,
    payload: AnomalyReviewUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    item = db.query(SuspiciousActivity).filter(SuspiciousActivity.id == activity_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Activity record not found")
    item.review_status = payload.review_status
    item.reviewed_by_admin_id = admin.id
    record_audit_log(
        db, admin.id, "ANOMALY_REVIEWED", "suspicious_activity", str(activity_id),
        metadata={"review_status": payload.review_status},
    )
    db.commit()
    return {"id": item.id, "review_status": item.review_status}


@router.get("/complaints")
def admin_list_complaints(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = db.query(Complaint).order_by(Complaint.created_at.desc()).all()
    if not rows:
        return []
    bk_ids = {c.booking_id for c in rows if c.booking_id}
    bk_map = (
        {b.id: b for b in db.query(Booking).filter(Booking.id.in_(bk_ids)).all()}
        if bk_ids
        else {}
    )
    svc_ids = {b.service_id for b in bk_map.values() if b.service_id}
    svc_map = (
        {s.id: s for s in db.query(Service).filter(Service.id.in_(svc_ids)).all()}
        if svc_ids
        else {}
    )
    prov_ids = {b.provider_id for b in bk_map.values() if b.provider_id}
    prov_map = (
        {p.id: p for p in db.query(ProviderProfile).filter(ProviderProfile.id.in_(prov_ids)).all()}
        if prov_ids
        else {}
    )
    user_ids = (
        {c.customer_id for c in rows}
        | {b.customer_id for b in bk_map.values() if b.customer_id}
        | {p.user_id for p in prov_map.values() if p.user_id}
    )
    user_map = (
        {u.id: u for u in db.query(User).filter(User.id.in_(user_ids)).all()}
        if user_ids
        else {}
    )

    out = []
    for c in rows:
        u = user_map.get(c.customer_id)
        b = bk_map.get(c.booking_id) if c.booking_id else None
        svc = svc_map.get(b.service_id) if b else None
        counterparty = None
        if b:
            if u and u.role == "customer" and b.provider_id and b.provider_id in prov_map:
                pu = user_map.get(prov_map[b.provider_id].user_id)
                counterparty = pu.full_name if pu else None
            elif u and u.role == "provider":
                cu = user_map.get(b.customer_id)
                counterparty = cu.full_name if cu else None
        out.append(
            {
                "id": c.id,
                "customer_id": c.customer_id,
                "submitter_name": u.full_name if u else None,
                "submitter_email": u.email if u else None,
                "submitter_role": u.role if u else None,
                "booking_id": c.booking_id,
                "booking_code": b.booking_code if b else None,
                "service_name": svc.name if svc else None,
                "counterparty_name": counterparty,
                "complaint_text": c.complaint_text,
                "predicted_category": c.predicted_category,
                "confidence_score": c.confidence_score,
                "selected_category": c.selected_category,
                "severity": c.severity,
                "status": c.status,
                "admin_resolution_notes": c.admin_resolution_notes,
                "created_at": c.created_at,
            }
        )
    return out


@router.put("/complaints/{complaint_id}")
async def resolve_complaint(
    complaint_id: int,
    payload: ComplaintResolutionUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    comp = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found")
    comp.status = payload.status
    comp.admin_resolution_notes = payload.admin_resolution_notes
    create_notification(
        db,
        user_id=comp.customer_id,
        title=f"Complaint #{comp.id} {payload.status.replace('_', ' ').title()}",
        message=f"Administrator action ({payload.status}): {payload.admin_resolution_notes}",
        notification_type="complaint",
        reference_id=comp.id,
    )
    record_audit_log(
        db,
        admin.id,
        "COMPLAINT_UPDATED",
        "complaint",
        str(complaint_id),
        metadata={"status": payload.status},
    )
    db.commit()
    db.refresh(comp)
    await ws_manager.send_to_user(
        comp.customer_id,
        "complaint_updated",
        {"complaint_id": comp.id, "status": comp.status},
    )
    return comp


@router.get("/ai-monitoring")
def admin_ai_monitoring(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    models = db.query(ModelVersion).order_by(ModelVersion.trained_at.desc()).all()
    logs = db.query(PredictionLog).order_by(PredictionLog.created_at.desc()).limit(50).all()
    return {
        "model_versions": models,
        "recent_predictions": logs,
    }


@router.get("/audit-logs")
def admin_audit_logs(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    return db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(100).all()


@router.get("/transactions")
def admin_transactions(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = (
        db.query(Transaction, Payment, Booking)
        .join(Payment, Transaction.payment_id == Payment.id)
        .join(Booking, Payment.booking_id == Booking.id)
        .order_by(Transaction.created_at.desc())
        .limit(100)
        .all()
    )
    return [
        {
            "id": tx.id,
            "transaction_ref": tx.transaction_ref,
            "booking_code": b.booking_code,
            "payment_method": p.payment_method,
            "amount": tx.amount,
            "platform_fee": tx.platform_fee,
            "provider_payout": tx.provider_payout,
            "status": tx.status,
            "created_at": tx.created_at,
        }
        for tx, p, b in rows
    ]


@router.get("/customer-activity")
def admin_customer_activity(_admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = (
        db.query(
            User.id,
            User.full_name,
            User.email,
            func.count(Booking.id).label("total_bookings"),
            func.coalesce(func.sum(Booking.quoted_price), 0.0).label("total_spend"),
        )
        .outerjoin(Booking, Booking.customer_id == User.id)
        .filter(User.role == "customer")
        .group_by(User.id, User.full_name, User.email)
        .all()
    )
    return [
        {
            "customer_id": uid,
            "full_name": name,
            "email": email,
            "total_bookings": int(cnt),
            "total_spend_inr": round(float(spend), 2),
        }
        for uid, name, email, cnt, spend in rows
    ]
