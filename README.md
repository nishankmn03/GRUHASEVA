# GRUHASEVA (ಗೃಹಸೇವೆ)

**Tagline:** *Smart Home Services. Intelligent Solutions.*  
**An AI-Powered Intelligent Home Service Management and Predictive Maintenance Platform Using Machine Learning and Deep Learning**

---

## Overview

GRUHASEVA connects household customers with verified service providers across eight service categories (*Plumbing, Electrical, Carpentry, Appliance Repair, Painting, Cleaning, Pest Control, General Maintenance*) through a modular **React + FastAPI + PostgreSQL/SQLite + Scikit-learn/OpenCV/Statsmodels** architecture.

### Distinguishing Baseline vs. Proposed Contributions
- **Baseline Research-Paper Context (Existing System Foundation):** Customer & provider registration, service categories, service discovery, booking creation & management, ratings/reviews, provider management, and administrative supervision.
- **Proposed GRUHASEVA Enhancements Implemented:**
  1. **NLP Complaint Classification** (`ai_services/complaint_classifier`)
  2. **ML Service-Provider Recommendation** (`ai_services/provider_recommendation`)
  3. **Predictive Demand Forecasting** (`ai_services/demand_forecasting`)
  4. **Computer Vision Damage Classification** (`ai_services/damage_classification`)
  5. **Grounded AI Chatbot Assistant** (`ai_services/chatbot`)
  6. **Conflict-Aware Intelligent Scheduling** (`ai_services/intelligent_scheduling`)
  7. **Fraud & Anomaly Detection** (`ai_services/anomaly_detection`)
  8. **Predictive Home Maintenance** (`ai_services/predictive_maintenance`)
  9. **Real-Time WebSocket Notifications & Chat**, **27-Table Normalized Schema**, and **Admin AI Monitoring & Audit Logs**.

---

## Project Structure

- `frontend/` — React.js 18 + Vite + Tailwind CSS + React Router + Axios SPA for Customer, Provider, and Admin portals.
- `backend/` — FastAPI REST + WebSocket backend, SQLAlchemy 2.0 ORM (27 tables), Alembic migrations, JWT + bcrypt RBAC, rate limiting.
- `ai_services/` — 8 modular AI/ML services with training/evaluation scripts (`train_all.py`) and persisted model artifacts.
- `infrastructure/` — Dockerfiles, Nginx reverse proxy, and deployment instructions.
- `docs/` — Architecture, ER/UML/DFD diagrams, REST API specs, testing reports, and full academic project report.
- `tests/` — Pytest functional, security/RBAC, and AI/ML integration test suites.

---

## Quick Start

### 1. Train AI/ML Models & Start Backend
```powershell
cd C:\Users\Nishank MN\.gemini\antigravity\scratch\GRUHASEVA
.\.venv\Scripts\python.exe ai_services\train_all.py
cd backend
..\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
```

### 2. Run Backend & AI Integration Tests
```powershell
.\.venv\Scripts\python.exe -m pytest tests -v
```

### 3. Start Frontend (Requires Node.js 20+)
```powershell
cd frontend
npm install
npm run dev
```

### 4. Demo Accounts (Seeded Automatically for Local Dev)
| Role | Email | Password |
|---|---|---|
| Customer | `ananya@gruhaseva.in` | `Customer@123` |
| Service Provider | `ramesh.plumbing@gruhaseva.in` | `Provider@123` |
| Administrator | `admin@gruhaseva.in` | `Admin@123` |

> Note: Demo seed bookings, synthetic ML training benchmarks (for anomaly detection, CV procedural baseline, and predictive maintenance), and local payment references are clearly labelled as development/testing data.
