"""Notifications, customer-provider messaging, complaints, and WebSocket endpoint."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, status
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.communication import Complaint, Conversation, Message, Notification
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
def file_complaint(
    payload: ComplaintCreate,
    current_user: User = Depends(require_any_authenticated),
    db: Session = Depends(get_db),
):
    # Integrate NLP complaint classifier when available
    from ai_services.complaint_classifier.service import classify_complaint_text

    pred = classify_complaint_text(payload.complaint_text)
    comp = Complaint(
        customer_id=current_user.id,
        booking_id=payload.booking_id,
        complaint_text=payload.complaint_text.strip(),
        predicted_category=pred.get("predicted_category"),
        confidence_score=pred.get("confidence"),
        selected_category=payload.selected_category or pred.get("predicted_category"),
        severity=payload.severity,
        status="open",
    )
    db.add(comp)
    db.commit()
    db.refresh(comp)
    return comp


@router.get("/complaints", response_model=list[ComplaintOut])
def list_my_complaints(
    current_user: User = Depends(require_any_authenticated), db: Session = Depends(get_db)
):
    q = db.query(Complaint)
    if current_user.role != "admin":
        q = q.filter(Complaint.customer_id == current_user.id)
    return q.order_by(Complaint.created_at.desc()).all()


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
