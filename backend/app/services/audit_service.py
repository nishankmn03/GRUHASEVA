"""Audit logging and notification helper services."""

import json
from typing import Any, Optional
from sqlalchemy.orm import Session
from app.models.communication import Notification
from app.models.intelligence import AuditLog, PredictionLog


def record_audit_log(
    db: Session,
    actor_user_id: Optional[int],
    action: str,
    target_type: str,
    target_id: Optional[str] = None,
    ip_address: Optional[str] = None,
    metadata: Optional[dict[str, Any]] = None,
) -> AuditLog:
    """Persist an administrative or security audit event."""
    entry = AuditLog(
        actor_user_id=actor_user_id,
        action=action,
        target_type=target_type,
        target_id=str(target_id) if target_id is not None else None,
        ip_address=ip_address,
        metadata_json=json.dumps(metadata) if metadata else None,
    )
    db.add(entry)
    db.flush()
    return entry


def create_notification(
    db: Session,
    user_id: int,
    title: str,
    message: str,
    notification_type: str = "booking",
    reference_id: Optional[int] = None,
) -> Notification:
    """Create an in-app notification for a user."""
    notif = Notification(
        user_id=user_id,
        title=title,
        message=message,
        notification_type=notification_type,
        reference_id=reference_id,
    )
    db.add(notif)
    db.flush()
    return notif


def log_prediction(
    db: Session,
    module_name: str,
    user_id: Optional[int],
    input_summary: str,
    output_summary: str,
    confidence: Optional[float],
    latency_ms: float,
) -> PredictionLog:
    """Record an AI/ML inference call for admin monitoring."""
    log = PredictionLog(
        module_name=module_name,
        user_id=user_id,
        input_summary=input_summary[:500],
        output_summary=output_summary[:500],
        confidence=confidence,
        latency_ms=round(latency_ms, 2),
    )
    db.add(log)
    db.flush()
    return log
