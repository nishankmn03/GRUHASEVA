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
        "title_kn": "ಗೃಹ ಸೇವೆಯನ್ನು ಬುಕ್ ಮಾಡುವುದು ಹೇಗೆ",
        "content": (
            "To book a service on GRUHASEVA: browse categories or describe your problem in the AI Complaint Classifier, "
            "choose a service and preferred date/time, review recommended verified providers, provide your address, "
            "and confirm the booking. You can track real-time booking status from your dashboard."
        ),
        "content_kn": (
            "ಗೃಹಸೇವೆಯಲ್ಲಿ ಸೇವೆಯನ್ನು ಬುಕ್ ಮಾಡಲು: ವರ್ಗಗಳನ್ನು ನೋಡಿ ಅಥವಾ AI ದೂರು ವರ್ಗೀಕರಣದಲ್ಲಿ ನಿಮ್ಮ ಸಮಸ್ಯೆಯನ್ನು ವಿವರಿಸಿ, "
            "ಸೇವೆ ಮತ್ತು ಸೂಕ್ತ ದಿನಾಂಕ/ಸಮಯವನ್ನು ಆಯ್ಕೆಮಾಡಿ, ಶಿಫಾರಸು ಮಾಡಲಾದ ಪರಿಶೀಲಿಸಿದ ಪೂರೈಕೆದಾರರನ್ನು ಪರಿಶೀಲಿಸಿ, "
            "ನಿಮ್ಮ ವಿಳಾಸವನ್ನು ನಮೂದಿಸಿ ಮತ್ತು ಬುಕಿಂಗ್ ದೃಢೀಕರಿಸಿ. ನಿಮ್ಮ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ನೈಜ-ಸಮಯದ ಸ್ಥಿತಿಯನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಬಹುದು."
        ),
    },
    {
        "id": "kb_cancellation_policy",
        "title": "Cancellation and rescheduling policy",
        "title_kn": "ರದ್ದತಿ ಮತ್ತು ಮರು-ನಿಗದಿ ನೀತಿ",
        "content": (
            "Customers can cancel pending, confirmed, or in-progress bookings from the My Bookings screen by providing "
            "a cancellation reason. Status history is recorded with timestamps for transparency."
        ),
        "content_kn": (
            "ಗ್ರಾಹಕರು 'ನನ್ನ ಬುಕಿಂಗ್‌ಗಳು' ವಿಭಾಗದಿಂದ ರದ್ದತಿ ಕಾರಣವನ್ನು ನೀಡಿ ಬಾಕಿ ಇರುವ, ದೃಢೀಕರಿಸಿದ ಅಥವಾ ಪ್ರಗತಿಯಲ್ಲಿರುವ "
            "ಬುಕಿಂಗ್‌ಗಳನ್ನು ರದ್ದುಗೊಳಿಸಬಹುದು. ಪಾರದರ್ಶಕತೆಗಾಗಿ ಸ್ಥಿತಿ ಇತಿಹಾಸವನ್ನು ಸಮಯದೊಂದಿಗೆ ದಾಖಲಿಸಲಾಗುತ್ತದೆ."
        ),
    },
    {
        "id": "kb_verification",
        "title": "Provider verification and trust",
        "title_kn": "ಪೂರೈಕೆದಾರರ ಪರಿಶೀಲನೆ ಮತ್ತು ವಿಶ್ವಾಸಾರ್ಹತೆ",
        "content": (
            "Service providers submit identity and trade verification documents during onboarding. Administrators review "
            "and approve verification requests before marking providers as verified on the platform."
        ),
        "content_kn": (
            "ಸೇವಾ ಪೂರೈಕೆದಾರರು ನೋಂದಣಿ ಸಮಯದಲ್ಲಿ ಗುರುತಿನ ಮತ್ತು ವೃತ್ತಿಪರ ಪರಿಶೀಲನಾ ದಾಖಲೆಗಳನ್ನು ಸಲ್ಲಿಸುತ್ತಾರೆ. "
            "ನಿರ್ವಾಹಕರು ಪರಿಶೀಲಿಸಿ ಅನುಮೋದಿಸಿದ ನಂತರವೇ ಅವರನ್ನು ಪರಿಶೀಲಿಸಿದ ಪೂರೈಕೆದಾರರೆಂದು ಗುರುತಿಸಲಾಗುತ್ತದೆ."
        ),
    },
    {
        "id": "kb_payments",
        "title": "Payment methods and billing",
        "title_kn": "ಪಾವತಿ ವಿಧಾನಗಳು ಮತ್ತು ಬಿಲ್ಲಿಂಗ್",
        "content": (
            "GRUHASEVA supports UPI, tokenized card checkout, netbanking, wallet, and cash settlement tracking. "
            "Raw payment card numbers are never stored on platform servers."
        ),
        "content_kn": (
            "ಗೃಹಸೇವೆ UPI, ಟೋಕನೈಸ್ಡ್ ಕಾರ್ಡ್ ಪಾವತಿ, ನೆಟ್‌ಬ್ಯಾಂಕಿಂಗ್, ವ್ಯಾಲೆಟ್ ಮತ್ತು ನಗದು ಪಾವತಿ ಟ್ರ್ಯಾಕಿಂಗ್ ಅನ್ನು ಬೆಂಬಲಿಸುತ್ತದೆ. "
            "ಕಾರ್ಡ್ ಸಂಖ್ಯೆಗಳನ್ನು ಸರ್ವರ್‌ಗಳಲ್ಲಿ ಎಂದಿಗೂ ಸಂಗ್ರಹಿಸಲಾಗುವುದಿಲ್ಲ."
        ),
    },
    {
        "id": "kb_damage_cv",
        "title": "Damage photo upload and AI suggestion",
        "title_kn": "ಹಾನಿಯ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮತ್ತು AI ಸಲಹೆ",
        "content": (
            "Customers can upload photos of household damage such as wall cracks, water leakage, electrical faults, "
            "or appliance issues. The computer vision module suggests a likely service category as decision support only; "
            "it does not certify structural or electrical safety."
        ),
        "content_kn": (
            "ಗೋಡೆಯ ಬಿರುಕುಗಳು, ನೀರು ಸೋರಿಕೆ, ವಿದ್ಯುತ್ ದೋಷಗಳು ಅಥವಾ ಉಪಕರಣಗಳ ಸಮಸ್ಯೆಗಳ ಫೋಟೋಗಳನ್ನು ಗ್ರಾಹಕರು ಅಪ್‌ಲೋಡ್ ಮಾಡಬಹುದು. "
            "ಕಂಪ್ಯೂಟರ್ ವಿಷನ್ ಮಾಡ್ಯೂಲ್ ಸೂಕ್ತ ಸೇವಾ ವರ್ಗವನ್ನು ಸಲಹೆಯಾಗಿ ಮಾತ್ರ ನೀಡುತ್ತದೆ; ಇದು ಕಟ್ಟಡ ಅಥವಾ ವಿದ್ಯುತ್ ಸುರಕ್ಷತೆಯನ್ನು ದೃಢೀಕರಿಸುವುದಿಲ್ಲ."
        ),
    },
    {
        "id": "kb_predictive_maintenance",
        "title": "Predictive home maintenance",
        "title_kn": "ಮುನ್ಸೂಚಕ ಗೃಹ ನಿರ್ವಹಣೆ",
        "content": (
            "Register household appliances like air conditioners, washing machines, geysers, and refrigerators with "
            "installation date and daily usage hours to receive preventive maintenance risk scores and reminders."
        ),
        "content_kn": (
            "AC, ವಾಷಿಂಗ್ ಮೆಷಿನ್, ಗೀಸರ್ ಮತ್ತು ಫ್ರಿಡ್ಜ್‌ಗಳಂತಹ ಉಪಕರಣಗಳನ್ನು ಸ್ಥಾಪಿಸಿದ ದಿನಾಂಕ ಮತ್ತು ದೈನಂದಿನ ಬಳಕೆಯ ಗಂಟೆಗಳೊಂದಿಗೆ "
            "ನೋಂದಾಯಿಸಿ ಮುನ್ಸೂಚಕ ನಿರ್ವಹಣಾ ಅಪಾಯದ ಅಂಕಗಳು ಮತ್ತು ಜ್ಞಾಪನೆಗಳನ್ನು ಪಡೆಯಿರಿ."
        ),
    },
]

_STATUS_LABELS_KN = {
    "pending": "ಬಾಕಿ ಇದೆ",
    "confirmed": "ದೃಢೀಕರಿಸಲಾಗಿದೆ",
    "in_progress": "ಪ್ರಗತಿಯಲ್ಲಿದೆ",
    "completed": "ಪೂರ್ಣಗೊಂಡಿದೆ",
    "cancelled": "ರದ್ದುಮಾಡಲಾಗಿದೆ",
    "rejected": "ತಿರಸ್ಕರಿಸಲಾಗಿದೆ",
}

_KN_INTENT_KEYWORDS = {
    "booking": ("ಬುಕಿಂಗ್", "ಸ್ಥಿತಿ", "ನೇಮಕಾತಿ", "ನನ್ನ ಬುಕಿಂಗ್"),
    "pricing": ("ದರ", "ಬೆಲೆ", "ಶುಲ್ಕ", "ಸೇವೆ", "ಸೇವೆಗಳು", "ವರ್ಗ", "ಪ್ಲಂಬಿಂಗ್", "ವಿದ್ಯುತ್", "ಸ್ವಚ್ಛತೆ", "ಪೇಂಟಿಂಗ್"),
    "provider": ("ಪೂರೈಕೆದಾರ", "ಪೂರೈಕೆದಾರರು", "ತಜ್ಞ", "ಲಭ್ಯ", "ಪರಿಶೀಲಿಸಿದ"),
}

_KB_VECTORIZER = TfidfVectorizer(stop_words="english")
_KB_MATRIX = _KB_VECTORIZER.fit_transform([f"{d['title']} {d['content']}" for d in KNOWLEDGE_BASE])


def answer_chat_query(
    query: str,
    db: Session,
    current_user: Optional[User] = None,
    session_id: str = "default",
    language: str = "en",
) -> dict:
    start = time.perf_counter()
    q_lower = query.lower().strip()
    is_kn = language == "kn"
    sources = []
    grounded_data = {}

    is_booking_intent = any(
        k in q_lower
        for k in ("my booking", "booking status", "status of", "upcoming", "appointment", *_KN_INTENT_KEYWORDS["booking"])
    )
    is_pricing_intent = any(
        k in q_lower
        for k in (
            "price", "cost", "charge", "rate", "services", "categories",
            "plumbing", "electrical", "ac", "cleaning", "carpentry", "painting", "pest",
            *_KN_INTENT_KEYWORDS["pricing"],
        )
    )
    is_provider_intent = any(
        k in q_lower for k in ("provider", "technician", "verified", "available", *_KN_INTENT_KEYWORDS["provider"])
    )

    # 1. Check authenticated booking status intent
    if is_booking_intent:
        if current_user is None:
            reply = (
                "ನಿಮ್ಮ ಲೈವ್ ಬುಕಿಂಗ್ ಸ್ಥಿತಿ ಮತ್ತು ನೇಮಕಾತಿ ವಿವರಗಳನ್ನು ನೋಡಲು ದಯವಿಟ್ಟು ಲಾಗಿನ್ ಮಾಡಿ."
                if is_kn
                else "Please log in to view your live booking status and appointment details."
            )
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
                reply = (
                    "ನಿಮ್ಮಲ್ಲಿ ಇನ್ನೂ ಯಾವುದೇ ಬುಕಿಂಗ್‌ಗಳು ದಾಖಲಾಗಿಲ್ಲ. 'ಹುಡುಕಿ ಮತ್ತು ಬುಕ್ ಮಾಡಿ' ವಿಭಾಗದಿಂದ ಹೊಸ ಬುಕಿಂಗ್ ರಚಿಸಬಹುದು."
                    if is_kn
                    else "You do not have any bookings recorded yet. You can create one from Services & Booking."
                )
            else:
                lines = []
                b_list = []
                for b in bookings:
                    svc = db.query(Service).filter(Service.id == b.service_id).first()
                    svc_name = svc.name if svc else "Service"
                    if is_kn:
                        st_label = _STATUS_LABELS_KN.get(b.status, b.status)
                        lines.append(
                            f"• {b.booking_code} ({svc_name}): ಸ್ಥಿತಿ '{st_label}', ನಿಗದಿತ ಸಮಯ {b.scheduled_at.strftime('%Y-%m-%d %H:%M')}, ಅಂದಾಜು ₹{b.quoted_price:.0f}"
                        )
                    else:
                        lines.append(
                            f"• {b.booking_code} ({svc_name}): status '{b.status}', scheduled {b.scheduled_at.strftime('%Y-%m-%d %H:%M')}, quoted INR {b.quoted_price:.0f}"
                        )
                    b_list.append({"booking_code": b.booking_code, "status": b.status, "service": svc_name})
                reply = (
                    ("ಡೇಟಾಬೇಸ್‌ನಿಂದ ನಿಮ್ಮ ಇತ್ತೀಚಿನ ಬುಕಿಂಗ್‌ಗಳು:\n" if is_kn else "Here are your most recent bookings from the database:\n")
                    + "\n".join(lines)
                )
                grounded_data["bookings"] = b_list
                sources.append("live_db:bookings")
            intent = "booking_status_lookup"

    # 2. Check live service pricing & catalog intent
    elif is_pricing_intent:
        cats = db.query(ServiceCategory).filter(ServiceCategory.is_active.is_(True)).all()
        svcs = db.query(Service).filter(Service.is_active.is_(True)).all()
        matched = [
            s for s in svcs
            if any(w in s.name.lower() or w in (s.description or "").lower() for w in q_lower.split() if len(w) > 2)
        ]
        display_svcs = matched[:5] if matched else svcs[:6]
        if is_kn:
            lines = [f"• {s.name}: ಮೂಲ ದರ ₹{s.base_price:.0f} (~{s.estimated_duration_minutes} ನಿಮಿಷಗಳು)" for s in display_svcs]
            cat_names = ", ".join(c.name for c in cats)
            reply = (
                f"ಗೃಹಸೇವೆಯಲ್ಲಿ ಲಭ್ಯವಿರುವ ವರ್ಗಗಳು: {cat_names}.\n"
                f"ಪರಿಶೀಲಿಸಿದ ಕ್ಯಾಟಲಾಗ್ ದರಗಳು (ಡೇಟಾಬೇಸ್‌ನ ಮೂಲ ದರಗಳು):\n" + "\n".join(lines) +
                "\nಗಮನಿಸಿ: ಅಂತಿಮ ಶುಲ್ಕವು ಪೂರೈಕೆದಾರರ ಪರಿಶೀಲನೆ ಮತ್ತು ನಿಗದಿತ ದರಗಳನ್ನು ಅವಲಂಬಿಸಿರುತ್ತದೆ."
            )
        else:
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
    elif is_provider_intent:
        provs = (
            db.query(ProviderProfile, User)
            .join(User, ProviderProfile.user_id == User.id)
            .filter(ProviderProfile.verification_status == "approved", ProviderProfile.is_available.is_(True))
            .order_by(ProviderProfile.average_rating.desc())
            .limit(4)
            .all()
        )
        if provs:
            if is_kn:
                lines = [
                    f"• {u.full_name} ({p.business_name or 'Independent'}) — {p.city}, ರೇಟಿಂಗ್ {p.average_rating}/5, ₹{p.base_hourly_rate:.0f}/ಗಂ"
                    for p, u in provs
                ]
                reply = "ಪ್ರಸ್ತುತ ಲಭ್ಯವಿರುವ ಪರಿಶೀಲಿಸಿದ ಪೂರೈಕೆದಾರರು:\n" + "\n".join(lines)
            else:
                lines = [
                    f"• {u.full_name} ({p.business_name or 'Independent'}) — {p.city}, rating {p.average_rating}/5, INR {p.base_hourly_rate:.0f}/hr"
                    for p, u in provs
                ]
                reply = "Currently available verified providers:\n" + "\n".join(lines)
            grounded_data["providers"] = [{"provider_id": p.id, "name": u.full_name} for p, u in provs]
        else:
            reply = (
                "ಪ್ರಸ್ತುತ ಯಾವುದೇ ಪರಿಶೀಲಿಸಿದ ಪೂರೈಕೆದಾರರು ಲಭ್ಯವಿಲ್ಲ. ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಮತ್ತೆ ಪರಿಶೀಲಿಸಿ."
                if is_kn
                else "No verified providers are currently marked available. Please check again shortly."
            )
        sources.append("live_db:provider_profiles")
        intent = "provider_lookup"

    # 4. Grounded KB TF-IDF retrieval fallback (plus Kannada keyword mapping for common topics)
    else:
        matched_doc = None
        if is_kn:
            kn_topic_map = [
                (("ರದ್ದು", "ರದ್ದತಿ", "ಮರು-ನಿಗದಿ"), "kb_cancellation_policy"),
                (("ಪಾವತಿ", "ಬಿಲ್", "upi", "ಕಾರ್ಡ್"), "kb_payments"),
                (("ಫೋಟೋ", "ಹಾನಿ", "ಚಿತ್ರ"), "kb_damage_cv"),
                (("ನಿರ್ವಹಣೆ", "ಉಪಕರಣ", "ಗೀಸರ್", "ಫ್ರಿಡ್ಜ್", "ac"), "kb_predictive_maintenance"),
                (("ಬುಕ್", "ಹೇಗೆ"), "kb_booking_flow"),
                (("ಪರಿಶೀಲನೆ", "ವಿಶ್ವಾಸ"), "kb_verification"),
            ]
            for keywords, doc_id in kn_topic_map:
                if any(kw in q_lower for kw in keywords):
                    matched_doc = next((d for d in KNOWLEDGE_BASE if d["id"] == doc_id), None)
                    break

        if matched_doc is None:
            q_vec = _KB_VECTORIZER.transform([query])
            sims = cosine_similarity(q_vec, _KB_MATRIX)[0]
            best_idx = int(np.argmax(sims))
            best_score = float(sims[best_idx])
            if best_score >= 0.12:
                matched_doc = KNOWLEDGE_BASE[best_idx]

        if matched_doc is not None:
            if is_kn:
                reply = f"{matched_doc['title_kn']}: {matched_doc['content_kn']}"
            else:
                reply = f"{matched_doc['title']}: {matched_doc['content']}"
            sources.append(f"kb:{matched_doc['id']}")
            intent = "kb_retrieval"
        else:
            reply = (
                "ಗೃಹಸೇವಾ ವರ್ಗಗಳು, ಪರಿಶೀಲಿಸಿದ ದರಗಳು, ಪೂರೈಕೆದಾರರ ಲಭ್ಯತೆ, ನಿಮ್ಮ ಬುಕಿಂಗ್ ಸ್ಥಿತಿ, "
                "ರದ್ದತಿ ನೀತಿಗಳು ಮತ್ತು ಮುನ್ಸೂಚಕ ನಿರ್ವಹಣೆಯ ಬಗ್ಗೆ ನಾನು ಸಹಾಯ ಮಾಡಬಲ್ಲೆ. ದಯವಿಟ್ಟು ಈ ವಿಷಯಗಳಲ್ಲಿ ನಿರ್ದಿಷ್ಟ ಪ್ರಶ್ನೆಯನ್ನು ಕೇಳಿ."
                if is_kn
                else (
                    "I can help with GRUHASEVA service categories, verified catalog prices, provider availability, "
                    "your booking status, cancellation policies, and predictive maintenance. Please ask a specific question "
                    "about any of these topics."
                )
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
