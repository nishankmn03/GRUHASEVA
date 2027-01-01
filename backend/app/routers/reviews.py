"""Customer review submission and provider review lookup endpoints."""

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.bookings import Booking, Review
from app.models.users import ProviderProfile, User
from app.schemas.bookings import ReviewCreate, ReviewOut
from app.services.audit_service import create_notification
from app.services.websocket_manager import ws_manager
from app.utils.security import require_customer

router = APIRouter(prefix="/reviews", tags=["Reviews"])


@router.post("", response_model=ReviewOut, status_code=status.HTTP_201_CREATED)
async def submit_review(
    payload: ReviewCreate,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    booking = db.query(Booking).filter(Booking.id == payload.booking_id).first()
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.customer_id != current_user.id:
        raise HTTPException(status_code=403, detail="You can only review your own bookings")
    if booking.status not in ("completed", "in_progress", "confirmed"):
        raise HTTPException(
            status_code=400,
            detail="Only accepted, in-progress, or completed bookings can be reviewed",
        )
    if not booking.provider_id:
        raise HTTPException(status_code=400, detail="Booking has no assigned provider")
    if db.query(Review).filter(Review.booking_id == booking.id).first():
        raise HTTPException(status_code=400, detail="Review already submitted for this booking")

    rev = Review(
        booking_id=booking.id,
        customer_id=current_user.id,
        provider_id=booking.provider_id,
        rating=payload.rating,
        comment=payload.comment,
    )
    db.add(rev)
    db.flush()

    stats = (
        db.query(func.avg(Review.rating), func.count(Review.id))
        .filter(Review.provider_id == booking.provider_id)
        .first()
    )
    prov = db.query(ProviderProfile).filter(ProviderProfile.id == booking.provider_id).first()
    if prov and stats:
        prov.average_rating = round(float(stats[0] or 0.0), 2)
        prov.total_reviews = int(stats[1] or 0)
        create_notification(
            db,
            user_id=prov.user_id,
            title="New Customer Review",
            message=f"You received a {payload.rating}-star review for booking {booking.booking_code}.",
            notification_type="review",
            reference_id=rev.id,
        )

    db.commit()
    db.refresh(rev)
    if prov:
        await ws_manager.send_to_user(
            prov.user_id,
            "review_submitted",
            {
                "review_id": rev.id,
                "booking_id": booking.id,
                "booking_code": booking.booking_code,
                "rating": rev.rating,
                "customer_name": current_user.full_name,
            },
        )
    return ReviewOut(
        id=rev.id,
        booking_id=rev.booking_id,
        customer_id=rev.customer_id,
        customer_name=current_user.full_name,
        provider_id=rev.provider_id,
        rating=rev.rating,
        comment=rev.comment,
        created_at=rev.created_at,
    )


@router.get("/{provider_id}", response_model=list[ReviewOut])
def get_provider_reviews(provider_id: int, db: Session = Depends(get_db)):
    rows = (
        db.query(Review, User)
        .join(User, Review.customer_id == User.id)
        .filter(Review.provider_id == provider_id)
        .order_by(Review.created_at.desc())
        .all()
    )
    return [
        ReviewOut(
            id=r.id,
            booking_id=r.booking_id,
            customer_id=r.customer_id,
            customer_name=u.full_name,
            provider_id=r.provider_id,
            rating=r.rating,
            comment=r.comment,
            created_at=r.created_at,
        )
        for r, u in rows
    ]
