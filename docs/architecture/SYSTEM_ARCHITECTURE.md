# GRUHASEVA System Architecture & Module Responsibilities

## 1. Layered Modular Architecture

```mermaid
flowchart TB
    UI["React.js Frontend (Customer / Provider / Admin SPA)"]
    WS["WebSocket Client (Real-Time Updates & Chat)"]
    NGINX["API Gateway / CORS / Rate Limit Middleware"]
    API["FastAPI REST + WebSocket Routers"]
    SEC["JWT Auth + Bcrypt + RBAC Guards"]
    AI["AI/ML Services Layer (8 Modules)"]
    ORM["SQLAlchemy 2.0 ORM (27 Normalized Tables)"]
    DB[("PostgreSQL / SQLite")]

    UI -->|Axios HTTPS/JSON| NGINX
    WS -->|WSS/WS| NGINX
    NGINX --> SEC --> API
    API --> AI
    API --> ORM --> DB
```

## 2. Module Responsibilities

| Module | Path | Responsibility |
|---|---|---|
| Frontend SPA | `frontend/src/` | Role-based portals (Customer, Provider, Admin), service discovery, AI tools, real-time notifications, messaging |
| Backend API | `backend/app/routers/` | REST endpoints for auth, customers, providers, services, bookings, reviews, communication, admin, and AI |
| Security & Middleware | `backend/app/utils/security.py`, `middleware/` | Bcrypt password hashing, JWT issuance/validation, RBAC guards, sliding-window rate limiter |
| Database Layer | `backend/app/models/`, `migrations/` | 27 normalized tables, constraints, indexes, Alembic migration scripts, idempotent dev seeding |
| AI/ML Services | `ai_services/` | Offline training/evaluation pipelines + real-time inference services for all 8 intelligence modules |
| Real-Time Engine | `backend/app/services/websocket_manager.py` | Per-user WebSocket connection registry pushing booking updates and chat messages |

## 3. Key Architectural Decisions
1. **PostgreSQL Primary + SQLite Local Fallback:** SQLAlchemy 2.0 ORM and Alembic support PostgreSQL in Docker/production while allowing instant zero-config local execution and isolated pytest runs via SQLite with `PRAGMA foreign_keys=ON`.
2. **Offline-Capable AI/ML Services:** All 8 AI/ML modules run cleanly on local CPU using Scikit-learn, SciPy, Statsmodels, and OpenCV without requiring paid third-party LLM or cloud Vision API keys.
3. **Human-in-the-Loop Safeguards:** Low-confidence NLP/CV predictions trigger manual category selection; anomaly detection is strictly advisory (`SuspiciousActivity` review queue); scheduling requires provider confirmation.
