# GRUHASEVA Diagrams: ER Diagram, UML & Data Flow Diagrams

## 1. Entity-Relationship (ER) Overview (27 Tables)

```mermaid
erDiagram
    USERS ||--o| CUSTOMER_PROFILES : has
    USERS ||--o| PROVIDER_PROFILES : has
    USERS ||--o{ LOCATIONS : owns
    USERS ||--o{ BOOKINGS : places
    USERS ||--o{ APPLIANCES : registers
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ AUDIT_LOGS : triggers

    PROVIDER_PROFILES ||--o{ PROVIDER_VERIFICATIONS : submits
    PROVIDER_PROFILES ||--o{ PROVIDER_SERVICES : offers
    PROVIDER_PROFILES ||--o{ PROVIDER_AVAILABILITY : defines
    PROVIDER_PROFILES ||--o{ BOOKINGS : fulfills
    PROVIDER_PROFILES ||--o{ REVIEWS : receives

    SERVICE_CATEGORIES ||--o{ SERVICES : groups
    SERVICES ||--o{ PROVIDER_SERVICES : mapped_to
    SERVICES ||--o{ BOOKINGS : requested_in

    BOOKINGS ||--o{ BOOKING_STATUS_HISTORY : tracks
    BOOKINGS ||--o| REVIEWS : rated_by
    BOOKINGS ||--o| PAYMENTS : settled_via
    PAYMENTS ||--o{ TRANSACTIONS : records

    APPLIANCES ||--o{ MAINTENANCE_RECORDS : logs
    APPLIANCES ||--o{ MAINTENANCE_REMINDERS : generates

    CONVERSATIONS ||--o{ MESSAGES : contains
```

## 2. Booking Workflow Sequence Diagram (UML)

```mermaid
sequenceDiagram
    actor C as Customer
    participant FE as React Frontend
    participant API as FastAPI Backend
    participant AI as AI/ML Services
    participant DB as PostgreSQL/SQLite
    actor P as Service Provider

    C->>FE: Describe issue / upload damage photo
    FE->>API: POST /api/ai/classify-complaint or /classify-damage
    API->>AI: Run TF-IDF or OpenCV+MLP inference
    AI-->>API: Predicted category + confidence
    API-->>FE: Suggested category
    FE->>API: GET /api/ai/recommend-providers & POST /api/ai/schedule
    API->>AI: Gradient-Boosted Ranker + SciPy conflict check
    AI-->>FE: Ranked providers & conflict-free slot
    C->>FE: Confirm booking
    FE->>API: POST /api/bookings
    API->>DB: Insert Booking + StatusHistory + Payment + Notification
    API-->>P: WebSocket notification (booking_created)
    P->>API: PUT /api/bookings/{id}/status (confirmed -> completed)
    API-->>C: WebSocket status update
    C->>API: POST /api/bookings/{id}/pay & POST /api/reviews
```

## 3. Data Flow Diagram (Level 1 DFD)

```mermaid
flowchart LR
    C[Customer] -->|Registration, Issue Text, Photo, Booking| P1((1.0 Auth & Discovery))
    P1 -->|Category & Provider Query| D1[(Services & Providers DB)]
    P1 -->|NLP / CV Request| P2((2.0 AI Intelligence Engine))
    P2 -->|Category & Ranked Providers| P1
    C -->|Booking Request| P3((3.0 Booking & Payment Processor))
    P3 -->|Status & Schedule| D2[(Bookings & Transactions DB)]
    P3 -->|Job Alert| PR[Service Provider]
    PR -->|Accept / Complete / Availability| P3
    D2 -->|Historical Bookings| P4((4.0 Admin Analytics & Forecasting))
    P4 -->|Forecasts, Anomalies, Audits| AD[Administrator]
```
