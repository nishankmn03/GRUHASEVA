"""Customer profile, address management, bookings, and household appliance endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.bookings import Booking, Payment, Review
from app.models.maintenance import Appliance, MaintenanceRecord, MaintenanceReminder
from app.models.services import Service, ServiceCategory
from app.models.users import CustomerProfile, Location, ProviderProfile, User
from app.schemas.maintenance import (
    ApplianceCreate,
    ApplianceOut,
    MaintenanceRecordCreate,
    MaintenanceRecordOut,
    MaintenanceReminderOut,
)
from app.schemas.users import (
    CustomerProfileOut,
    CustomerProfileUpdate,
    LocationCreate,
    LocationOut,
)
from app.utils.security import require_customer

router = APIRouter(prefix="/customers", tags=["Customers"])


@router.get("/profile", response_model=CustomerProfileOut)
def get_customer_profile(
    current_user: User = Depends(require_customer), db: Session = Depends(get_db)
):
    profile = db.query(CustomerProfile).filter(CustomerProfile.user_id == current_user.id).first()
    if not profile:
        profile = CustomerProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)

    return CustomerProfileOut(
        id=profile.id,
        user_id=current_user.id,
        full_name=current_user.full_name,
        email=current_user.email,
        phone=current_user.phone,
        default_address=profile.default_address,
        city=profile.city,
        state=profile.state,
        postal_code=profile.postal_code,
        preferred_language=profile.preferred_language,
        emergency_contact=profile.emergency_contact,
    )


@router.put("/profile", response_model=CustomerProfileOut)
def update_customer_profile(
    payload: CustomerProfileUpdate,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    profile = db.query(CustomerProfile).filter(CustomerProfile.user_id == current_user.id).first()
    if not profile:
        profile = CustomerProfile(user_id=current_user.id)
        db.add(profile)

    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone
    for field in ("default_address", "city", "state", "postal_code", "preferred_language", "emergency_contact"):
        val = getattr(payload, field)
        if val is not None:
            setattr(profile, field, val)

    db.commit()
    db.refresh(profile)
    return get_customer_profile(current_user=current_user, db=db)


@router.get("/bookings")
def get_customer_bookings(
    current_user: User = Depends(require_customer), db: Session = Depends(get_db)
):
    rows = (
        db.query(Booking)
        .filter(Booking.customer_id == current_user.id)
        .order_by(Booking.scheduled_at.desc())
        .all()
    )
    if not rows:
        return []
    booking_ids = [b.id for b in rows]
    svc_ids = {b.service_id for b in rows if b.service_id}
    prov_ids = {b.provider_id for b in rows if b.provider_id}

    services = db.query(Service).filter(Service.id.in_(svc_ids)).all() if svc_ids else []
    svc_map = {s.id: s for s in services}
    cat_ids = {s.category_id for s in services if s.category_id}
    cat_map = (
        {c.id: c for c in db.query(ServiceCategory).filter(ServiceCategory.id.in_(cat_ids)).all()}
        if cat_ids
        else {}
    )
    provs = db.query(ProviderProfile).filter(ProviderProfile.id.in_(prov_ids)).all() if prov_ids else []
    prov_map = {p.id: p for p in provs}
    prov_user_ids = {p.user_id for p in provs if p.user_id}
    prov_user_map = (
        {u.id: u for u in db.query(User).filter(User.id.in_(prov_user_ids)).all()}
        if prov_user_ids
        else {}
    )
    pay_map = {p.booking_id: p for p in db.query(Payment).filter(Payment.booking_id.in_(booking_ids)).all()}
    rev_map = {r.booking_id: r for r in db.query(Review).filter(Review.booking_id.in_(booking_ids)).all()}

    results = []
    for b in rows:
        svc = svc_map.get(b.service_id)
        cat = cat_map.get(svc.category_id) if svc else None
        prov = prov_map.get(b.provider_id) if b.provider_id else None
        prov_user = prov_user_map.get(prov.user_id) if prov else None
        pay = pay_map.get(b.id)
        rev = rev_map.get(b.id)
        results.append(
            {
                "id": b.id,
                "booking_code": b.booking_code,
                "service_id": b.service_id,
                "service_name": svc.name if svc else "Service",
                "category_name": cat.name if cat else None,
                "provider_id": b.provider_id,
                "provider_name": prov_user.full_name if prov_user else "Pending Assignment",
                "service_address": b.service_address,
                "city": b.city,
                "scheduled_at": b.scheduled_at,
                "estimated_duration_minutes": b.estimated_duration_minutes,
                "status": b.status,
                "damage_image_path": b.damage_image_path,
                "quoted_price": b.quoted_price,
                "final_price": b.final_price,
                "payment_status": pay.payment_status if pay else "pending",
                "has_review": rev is not None,
                "review_rating": rev.rating if rev else None,
                "created_at": b.created_at,
            }
        )
    return results


@router.get("/locations", response_model=list[LocationOut])
def list_locations(current_user: User = Depends(require_customer), db: Session = Depends(get_db)):
    return db.query(Location).filter(Location.user_id == current_user.id).all()


@router.post("/locations", response_model=LocationOut, status_code=status.HTTP_201_CREATED)
def add_location(
    payload: LocationCreate,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    if payload.is_default:
        db.query(Location).filter(Location.user_id == current_user.id).update({"is_default": False})
    loc = Location(user_id=current_user.id, **payload.model_dump())
    db.add(loc)
    db.commit()
    db.refresh(loc)
    return loc


@router.put("/locations/{location_id}/default")
def set_default_location(
    location_id: int,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    loc = db.query(Location).filter(Location.id == location_id, Location.user_id == current_user.id).first()
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    db.query(Location).filter(Location.user_id == current_user.id).update({"is_default": False})
    loc.is_default = True
    profile = db.query(CustomerProfile).filter(CustomerProfile.user_id == current_user.id).first()
    if profile:
        profile.default_address = loc.address_line1
        profile.city = loc.city
        profile.state = loc.state
        profile.postal_code = loc.postal_code
    db.commit()
    return {"message": "Default address updated"}


@router.delete("/locations/{location_id}")
def delete_location(
    location_id: int,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    loc = db.query(Location).filter(Location.id == location_id, Location.user_id == current_user.id).first()
    if not loc:
        raise HTTPException(status_code=404, detail="Location not found")
    db.delete(loc)
    db.commit()
    return {"message": "Location deleted"}


@router.get("/appliances", response_model=list[ApplianceOut])
def list_appliances(current_user: User = Depends(require_customer), db: Session = Depends(get_db)):
    return db.query(Appliance).filter(Appliance.customer_id == current_user.id).all()


@router.post("/appliances", response_model=ApplianceOut, status_code=status.HTTP_201_CREATED)
def add_appliance(
    payload: ApplianceCreate,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    app = Appliance(customer_id=current_user.id, **payload.model_dump())
    db.add(app)
    db.commit()
    db.refresh(app)
    return app


@router.get("/maintenance-records", response_model=list[MaintenanceRecordOut])
def list_maintenance_records(
    current_user: User = Depends(require_customer), db: Session = Depends(get_db)
):
    return (
        db.query(MaintenanceRecord)
        .filter(MaintenanceRecord.customer_id == current_user.id)
        .order_by(MaintenanceRecord.performed_date.desc())
        .all()
    )


@router.post("/maintenance-records", response_model=MaintenanceRecordOut, status_code=status.HTTP_201_CREATED)
def add_maintenance_record(
    payload: MaintenanceRecordCreate,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    if payload.appliance_id:
        appliance = (
            db.query(Appliance)
            .filter(Appliance.id == payload.appliance_id, Appliance.customer_id == current_user.id)
            .first()
        )
        if not appliance:
            raise HTTPException(status_code=404, detail="Appliance not found")
        appliance.last_serviced_date = payload.performed_date
        appliance.condition_status = "good"

    rec = MaintenanceRecord(customer_id=current_user.id, **payload.model_dump())
    db.add(rec)
    db.commit()
    db.refresh(rec)
    return rec


@router.get("/maintenance-reminders", response_model=list[MaintenanceReminderOut])
def list_maintenance_reminders(
    current_user: User = Depends(require_customer), db: Session = Depends(get_db)
):
    return (
        db.query(MaintenanceReminder)
        .filter(
            MaintenanceReminder.customer_id == current_user.id,
            MaintenanceReminder.is_dismissed.is_(False),
        )
        .order_by(MaintenanceReminder.suggested_date.asc())
        .all()
    )


@router.put("/maintenance-reminders/{reminder_id}")
def update_maintenance_reminder(
    reminder_id: int,
    action: str = "complete",
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    rem = (
        db.query(MaintenanceReminder)
        .filter(MaintenanceReminder.id == reminder_id, MaintenanceReminder.customer_id == current_user.id)
        .first()
    )
    if not rem:
        raise HTTPException(status_code=404, detail="Reminder not found")
    if action == "dismiss":
        rem.is_dismissed = True
    else:
        rem.is_completed = True
        rem.is_dismissed = True
    db.commit()
    return {"id": rem.id, "is_completed": rem.is_completed, "is_dismissed": rem.is_dismissed}
