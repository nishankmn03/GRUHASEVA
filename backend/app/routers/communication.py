"""Notifications, customer-provider messaging, complaints, and WebSocket endpoint."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.bookings import Booking
from app.models.communication import Complaint, Conversation, Message, Notification
from app.models.services import Service
from app.models.users import ProviderProfile, User
from app.schemas.communication import (
    ComplaintCreate,
    ComplaintOut,
    ConversationCreate,
    MessageCreate,
    MessageOut,
    NotificationOut,
)
from app.services.audit_service import create_notification
from app.services.websocket_manager import ws_manager
from app.utils.security import decode_access_token, require_any_authenticated

router = APIRouter(tags=["Communication"])


@router.get("/notifications", response_model=list[NotificationOut])
def list_notifications(
    current_user: User = Depends(require_any_authenticated), db: Session = Depends(get_db)
):
    return (
        db.query(Notification)
        .filter(Notification.user_id == current_user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )


@router.put("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    notif = (
        db.query(Notification)
        .filter(Notification.id == notification_id, Notification.user_id == current_user.id)
        .first()
    )
    if not notif:
        raise HTTPException(status_code=404, detail="Notification not found")
    notif.is_read = True
    db.commit()
    return {"message": "Marked as read"}


@router.get("/conversations")
def list_conversations(
    current_user: User = Depends(require_any_authenticated), db: Session = Depends(get_db)
):
    rows = (
        db.query(Conversation)
        .filter(
            (Conversation.customer_id == current_user.id)
            | (Conversation.provider_user_id == current_user.id)
        )
        .order_by(Conversation.updated_at.desc())
        .all()
    )
    out = []
    for c in rows:
        other_id = c.provider_user_id if c.customer_id == current_user.id else c.customer_id
        other = db.query(User).filter(User.id == other_id).first()
        out.append(
            {
                "id": c.id,
                "booking_id": c.booking_id,
                "customer_id": c.customer_id,
                "provider_user_id": c.provider_user_id,
                "other_party_name": other.full_name if other else "User",
                "last_message_at": c.last_message_at,
            }
        )
    return out


@router.post("/conversations", status_code=status.HTTP_201_CREATED)
def create_or_get_conversation(
    payload: ConversationCreate,
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    if current_user.role == "customer":
        if payload.provider_id is not None:
            prov_prof = db.query(ProviderProfile).filter(ProviderProfile.id == payload.provider_id).first()
            if not prov_prof:
                raise HTTPException(status_code=404, detail="Provider not found")
            provider_user_id = prov_prof.user_id
        elif payload.provider_user_id is not None:
            prov_user = db.query(User).filter(User.id == payload.provider_user_id, User.role == "provider").first()
            if prov_user:
                provider_user_id = prov_user.id
            else:
                prov_prof = db.query(ProviderProfile).filter(ProviderProfile.id == payload.provider_user_id).first()
                if not prov_prof:
                    raise HTTPException(status_code=404, detail="Provider not found")
                provider_user_id = prov_prof.user_id
        else:
            raise HTTPException(status_code=400, detail="provider_id or provider_user_id is required")
        customer_id = current_user.id
    elif current_user.role == "provider":
        if not payload.customer_id:
            raise HTTPException(status_code=400, detail="customer_id is required")
        customer_id = payload.customer_id
        provider_user_id = current_user.id
    else:
        raise HTTPException(status_code=403, detail="Only customers and providers initiate chats")

    existing = (
        db.query(Conversation)
        .filter(
            Conversation.customer_id == customer_id,
            Conversation.provider_user_id == provider_user_id,
            Conversation.booking_id == payload.booking_id,
        )
        .first()
    )
    if existing:
        return {"id": existing.id, "customer_id": customer_id, "provider_user_id": provider_user_id}

    conv = Conversation(
        booking_id=payload.booking_id,
        customer_id=customer_id,
        provider_user_id=provider_user_id,
    )
    db.add(conv)
    db.commit()
    db.refresh(conv)
    return {"id": conv.id, "customer_id": customer_id, "provider_user_id": provider_user_id}


@router.get("/conversations/{conversation_id}/messages", response_model=list[MessageOut])
def get_messages(
    conversation_id: int,
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if current_user.id not in (conv.customer_id, conv.provider_user_id) and current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Not a participant in this conversation")

    rows = (
        db.query(Message, User)
        .join(User, Message.sender_id == User.id)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc())
        .all()
    )
    return [
        MessageOut(
            id=m.id,
            conversation_id=m.conversation_id,
            sender_id=m.sender_id,
            sender_name=u.full_name,
            content=m.content,
            is_read=m.is_read,
            created_at=m.created_at,
        )
        for m, u in rows
    ]


@router.post("/conversations/{conversation_id}/messages", response_model=MessageOut, status_code=201)
async def send_chat_message(
    conversation_id: int,
    payload: MessageCreate,
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    conv = db.query(Conversation).filter(Conversation.id == conversation_id).first()
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")
    if current_user.id not in (conv.customer_id, conv.provider_user_id):
        raise HTTPException(status_code=403, detail="Not a participant in this conversation")

    msg = Message(
        conversation_id=conversation_id,
        sender_id=current_user.id,
        content=payload.content.strip(),
    )
    conv.last_message_at = datetime.now(timezone.utc)
    db.add(msg)
    recipient_id = conv.provider_user_id if current_user.id == conv.customer_id else conv.customer_id
    create_notification(
        db,
        user_id=recipient_id,
        title=f"New Message from {current_user.full_name}",
        message=payload.content.strip()[:120],
        notification_type="chat",
        reference_id=conversation_id,
    )
    db.commit()
    db.refresh(msg)
    out = MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        sender_id=msg.sender_id,
        sender_name=current_user.full_name,
        content=msg.content,
        is_read=msg.is_read,
        created_at=msg.created_at,
    )
    await ws_manager.send_to_user(
        recipient_id,
        "chat_message",
        {
            "id": msg.id,
            "conversation_id": conversation_id,
            "sender_id": current_user.id,
            "sender_name": current_user.full_name,
            "content": msg.content,
            "created_at": msg.created_at.isoformat(),
        },
    )
    return out


@router.post("/complaints", response_model=ComplaintOut, status_code=status.HTTP_201_CREATED)
async def file_complaint(
    payload: ComplaintCreate,
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    from ai_services.complaint_classifier.service import classify_complaint_text

    booking_code = None
    service_name = (payload.service_name or "").strip() or None
    counterparty_name = (payload.counterparty_name or "").strip() or None
    if payload.booking_id is not None:
        bk = db.query(Booking).filter(Booking.id == payload.booking_id).first()
        if not bk:
            raise HTTPException(status_code=404, detail="Referenced booking not found")
        booking_code = bk.booking_code
        svc = db.query(Service).filter(Service.id == bk.service_id).first()
        if svc and not service_name:
            service_name = svc.name
        if not counterparty_name:
            if current_user.role == "customer" and bk.provider_id:
                prov = db.query(ProviderProfile).filter(ProviderProfile.id == bk.provider_id).first()
                prov_user = db.query(User).filter(User.id == prov.user_id).first() if prov else None
                counterparty_name = prov_user.full_name if prov_user else None
            elif current_user.role == "provider":
                cust_user = db.query(User).filter(User.id == bk.customer_id).first()
                counterparty_name = cust_user.full_name if cust_user else None

    raw_text = payload.complaint_text.strip()
    if payload.booking_id is None and (service_name or counterparty_name):
        meta_parts = []
        if service_name:
            meta_parts.append(f"Service: {service_name}")
        if counterparty_name:
            label = "Provider" if current_user.role == "customer" else "Customer"
            meta_parts.append(f"{label}: {counterparty_name}")
        prefix = f"[{' | '.join(meta_parts)}] "
        if not raw_text.startswith("["):
            raw_text = f"{prefix}{raw_text}"

    pred = classify_complaint_text(raw_text)
    comp = Complaint(
        customer_id=current_user.id,
        booking_id=payload.booking_id,
        complaint_text=raw_text,
        predicted_category=pred.get("predicted_category"),
        confidence_score=pred.get("confidence"),
        selected_category=payload.selected_category or pred.get("predicted_category"),
        severity=payload.severity,
        status="open",
    )
    db.add(comp)
    db.flush()

    admins = db.query(User).filter(User.role == "admin", User.is_active.is_(True)).all()
    for adm in admins:
        create_notification(
            db,
            user_id=adm.id,
            title=f"New {current_user.role.title()} Complaint #{comp.id}",
            message=(
                f"{current_user.full_name} ({current_user.role}) submitted a {comp.severity} "
                f"complaint ({comp.predicted_category}): {comp.complaint_text[:120]}"
            ),
            notification_type="complaint",
            reference_id=comp.id,
        )

    db.commit()
    db.refresh(comp)

    for adm in admins:
        await ws_manager.send_to_user(
            adm.id,
            "complaint_created",
            {"complaint_id": comp.id, "role": current_user.role, "severity": comp.severity},
        )

    return ComplaintOut(
        id=comp.id,
        customer_id=comp.customer_id,
        submitter_name=current_user.full_name,
        submitter_email=current_user.email,
        submitter_role=current_user.role,
        booking_id=comp.booking_id,
        booking_code=booking_code,
        service_name=service_name,
        counterparty_name=counterparty_name,
        complaint_text=comp.complaint_text,
        predicted_category=comp.predicted_category,
        confidence_score=comp.confidence_score,
        selected_category=comp.selected_category,
        severity=comp.severity,
        status=comp.status,
        admin_resolution_notes=comp.admin_resolution_notes,
        created_at=comp.created_at,
    )


@router.get("/complaints", response_model=list[ComplaintOut])
def list_my_complaints(
    current_user: User = Depends(require_any_authenticated), db: Session = Depends(get_db)
):
    q = db.query(Complaint)
    if current_user.role != "admin":
        q = q.filter(Complaint.customer_id == current_user.id)
    rows = q.order_by(Complaint.created_at.desc()).all()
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
            ComplaintOut(
                id=c.id,
                customer_id=c.customer_id,
                submitter_name=u.full_name if u else None,
                submitter_email=u.email if u else None,
                submitter_role=u.role if u else None,
                booking_id=c.booking_id,
                booking_code=b.booking_code if b else None,
                service_name=svc.name if svc else None,
                counterparty_name=counterparty,
                complaint_text=c.complaint_text,
                predicted_category=c.predicted_category,
                confidence_score=c.confidence_score,
                selected_category=c.selected_category,
                severity=c.severity,
                status=c.status,
                admin_resolution_notes=c.admin_resolution_notes,
                created_at=c.created_at,
            )
        )
    return out


@router.websocket("/ws/{token}")
async def websocket_endpoint(websocket: WebSocket, token: str):
    try:
        payload = decode_access_token(token)
        user_id = int(payload["sub"])
    except Exception:
        await websocket.close(code=4001)
        return

    await ws_manager.connect(user_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(user_id, websocket)
