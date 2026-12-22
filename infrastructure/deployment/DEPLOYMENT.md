# GRUHASEVA Deployment & Operations Guide

## 1. Local Development Setup

### Backend (FastAPI + AI/ML)
```powershell
cd C:\Users\Nishank MN\.gemini\antigravity\scratch\GRUHASEVA
.\.venv\Scripts\Activate.ps1
python ai_services/train_all.py
cd backend
uvicorn app.main:app --reload --port 8000
```
- API Docs (Swagger): `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/health`

### Frontend (React + Vite)
Requires Node.js 20+:
```powershell
cd C:\Users\Nishank MN\.gemini\antigravity\scratch\GRUHASEVA\frontend
npm install
npm run dev
```
- App URL: `http://localhost:5173`

## 2. Docker Full-Stack Deployment (PostgreSQL + FastAPI + Nginx/React)
```powershell
copy .env.example .env
# Edit .env and set a strong JWT_SECRET_KEY and POSTGRES_PASSWORD
docker compose up --build -d
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- PostgreSQL: `localhost:5432`

## 3. Production Hardening Checklist
- Terminate TLS (HTTPS) behind a reverse proxy (Caddy/Nginx/Cloudflare) with HSTS enabled.
- Replace `JWT_SECRET_KEY` with a 256-bit cryptographically random secret.
- Schedule daily PostgreSQL backups using `pg_dump`.
- Configure external object storage (S3/GCS) for uploaded verification and damage images if scaling horizontally.
