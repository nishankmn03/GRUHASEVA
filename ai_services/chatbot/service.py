"""AI-Powered Conversational Assistant (TF-IDF Knowledge Retrieval + Live DB Grounding)."""

import time
from typing import Optional
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity
from sqlalchemy.orm import Session
from app.models.bookings import Booking
from app.models.services import Service, ServiceCategory
from app.models.users import ProviderProfile, User

KNOWLEDGE_BASE = [
    {
        "id": "kb_booking_flow",
        "title": "How to book a home service",
        "content": (
            "To book a service on GRUHASEVA: browse categories or describe your problem in the AI Complaint Classifier, "
            "choose a service and preferred date/time, review recommended verified providers, provide your address, "
            "and confirm the booking. You can track real-time booking status from your dashboard."
        ),
    },
    {
        "id": "kb_cancellation_policy",
        "title": "Cancellation and rescheduling policy",
        "content": (
            "Customers can cancel pending, confirmed, or in-progress bookings from the My Bookings screen by providing "
            "a cancellation reason. Status history is recorded with timestamps for transparency."
        ),
    },
    {
        "id": "kb_verification",
        "title": "Provider verification and trust",
        "content": (
            "Service providers submit identity and trade verification documents during onboarding. Administrators review "
            "and approve verification requests before marking providers as verified on the platform."
        ),
    },
    {
        "id": "kb_payments",
        "title": "Payment methods and billing",
        "content": (
            "GRUHASEVA supports UPI, tokenized card checkout, netbanking, wallet, and cash settlement tracking. "
            "Raw payment card numbers are never stored on platform servers."
        ),
    },
    {
        "id": "kb_damage_cv",
        "title": "Damage photo upload and AI suggestion",
        "content": (
            "Customers can upload photos of household damage such as wall cracks, water leakage, electrical faults, "
            "or appliance issues. The computer vision module suggests a likely service category as decision support only; "
            "it does not certify structural or electrical safety."
        ),
    },
    {
        "id": "kb_predictive_maintenance",
        "title": "Predictive home maintenance",
        "content": (
            "Register household appliances like air conditioners, washing machines, geysers, and refrigerators with "
            "installation date and daily usage hours to receive preventive maintenance risk scores and reminders."
        ),
    },
]

_KB_VECTORIZER = TfidfVectorizer(stop_words="english")
_KB_MATRIX = _KB_VECTORIZER.fit_transform([f"{d['title']} {d['content']}" for d in KNOWLEDGE_BASE])


def answer_chat_query(
    query: str,
    db: Session,
    current_user: Optional[User] = None,
    session_id: str = "default",
) -> dict:
    start = time.perf_counter()
    q_lower = query.lower().strip()
    sources = []
    grounded_data = {}

    # 1. Check authenticated booking status intent
    if any(k in q_lower for k in ("my booking", "booking status", "status of", "upcoming", "appointment")):
        if current_user is None:
            reply = "Please log in to view your live booking status and appointment details."
            intent = "booking_status_auth_required"
        else:
            bookings = (
                db.query(Booking)
                .filter(Booking.customer_id == current_user.id)
                .order_by(Booking.created_at.desc())
                .limit(3)
                .all()
            )
            if not bookings:
                reply = "You do not have any bookings recorded yet. You can create one from Services & Booking."
            else:
                lines = []
                b_list = []
                for b in bookings:
                    svc = db.query(Service).filter(Service.id == b.service_id).first()
                    svc_name = svc.name if svc else "Service"
                    lines.append(
                        f"• {b.booking_code} ({svc_name}): status '{b.status}', scheduled {b.scheduled_at.strftime('%Y-%m-%d %H:%M')}, quoted INR {b.quoted_price:.0f}"
                    )
                    b_list.append({"booking_code": b.booking_code, "status": b.status, "service": svc_name})
                reply = "Here are your most recent bookings from the database:\n" + "\n".join(lines)
                grounded_data["bookings"] = b_list
                sources.append("live_db:bookings")
            intent = "booking_status_lookup"

    # 2. Check live service pricing & catalog intent
    elif any(k in q_lower for k in ("price", "cost", "charge", "rate", "services", "categories", "plumbing", "electrical", "ac", "cleaning", "carpentry", "painting", "pest")):
        cats = db.query(ServiceCategory).filter(ServiceCategory.is_active.is_(True)).all()
        svcs = db.query(Service).filter(Service.is_active.is_(True)).all()
        matched = [s for s in svcs if any(w in s.name.lower() or w in (s.description or "").lower() for w in q_lower.split() if len(w) > 2)]
        display_svcs = matched[:5] if matched else svcs[:6]
        lines = [f"• {s.name}: base price INR {s.base_price:.0f} (~{s.estimated_duration_minutes} mins)" for s in display_svcs]
        cat_names = ", ".join(c.name for c in cats)
        reply = (
            f"Available categories on GRUHASEVA: {cat_names}.\n"
            f"Verified catalog pricing (exact base rates from database):\n" + "\n".join(lines) +
            "\nNote: Final charges depend on provider inspection and custom rates."
        )
        grounded_data["services"] = [{"id": s.id, "name": s.name, "base_price": s.base_price} for s in display_svcs]
        sources.append("live_db:services")
        intent = "service_catalog_lookup"

    # 3. Provider availability lookup
    elif any(k in q_lower for k in ("provider", "technician", "verified", "available")):
        provs = (
            db.query(ProviderProfile, User)
            .join(User, ProviderProfile.user_id == User.id)
            .filter(ProviderProfile.verification_status == "approved", ProviderProfile.is_available.is_(True))
            .order_by(ProviderProfile.average_rating.desc())
            .limit(4)
            .all()
        )
        if provs:
            lines = [
                f"• {u.full_name} ({p.business_name or 'Independent'}) — {p.city}, rating {p.average_rating}/5, INR {p.base_hourly_rate:.0f}/hr"
                for p, u in provs
            ]
            reply = "Currently available verified providers:\n" + "\n".join(lines)
            grounded_data["providers"] = [{"provider_id": p.id, "name": u.full_name} for p, u in provs]
        else:
            reply = "No verified providers are currently marked available. Please check again shortly."
        sources.append("live_db:provider_profiles")
        intent = "provider_lookup"

    # 4. Grounded KB TF-IDF retrieval fallback
    else:
        q_vec = _KB_VECTORIZER.transform([query])
        sims = cosine_similarity(q_vec, _KB_MATRIX)[0]
        best_idx = int(np.argmax(sims))
        best_score = float(sims[best_idx])
        if best_score >= 0.12:
            doc = KNOWLEDGE_BASE[best_idx]
            reply = f"{doc['title']}: {doc['content']}"
            sources.append(f"kb:{doc['id']}")
            intent = "kb_retrieval"
        else:
            reply = (
                "I can help with GRUHASEVA service categories, verified catalog prices, provider availability, "
                "your booking status, cancellation policies, and predictive maintenance. Please ask a specific question "
                "about any of these topics."
            )
            sources.append("kb:fallback")
            intent = "general_guidance"

    latency_ms = round((time.perf_counter() - start) * 1000, 2)
    return {
        "session_id": session_id,
        "reply": reply,
        "intent": intent,
        "sources": sources,
        "grounded_data": grounded_data or None,
        "latency_ms": latency_ms,
    }
