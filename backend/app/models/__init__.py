"""Export all 27 ORM models for metadata discovery and Alembic migrations."""

from app.models.users import (
    User,
    CustomerProfile,
    ProviderProfile,
    ProviderVerification,
    Location,
)
from app.models.services import (
    ServiceCategory,
    Service,
    ProviderService,
    ProviderAvailability,
)
from app.models.bookings import (
    Booking,
    BookingStatusHistory,
    Review,
    Payment,
    Transaction,
)
from app.models.communication import (
    Notification,
    Conversation,
    Message,
    Complaint,
)
from app.models.maintenance import (
    Appliance,
    MaintenanceRecord,
    MaintenanceReminder,
)
from app.models.intelligence import (
    RecommendationHistory,
    SuspiciousActivity,
    ChatbotConversation,
    ModelVersion,
    PredictionLog,
    AuditLog,
    DamageImage,
)

__all__ = [
    "User",
    "CustomerProfile",
    "ProviderProfile",
    "ProviderVerification",
    "Location",
    "ServiceCategory",
    "Service",
    "ProviderService",
    "ProviderAvailability",
    "Booking",
    "BookingStatusHistory",
    "Review",
    "Payment",
    "Transaction",
    "Notification",
    "Conversation",
    "Message",
    "Complaint",
    "Appliance",
    "MaintenanceRecord",
    "MaintenanceReminder",
    "RecommendationHistory",
    "SuspiciousActivity",
    "ChatbotConversation",
    "ModelVersion",
    "PredictionLog",
    "AuditLog",
    "DamageImage",
]
