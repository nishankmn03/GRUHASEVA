"""Authentication endpoints: register, login, logout, current user."""

from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.users import CustomerProfile, ProviderProfile, User
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserSummary
from app.services.audit_service import record_audit_log
from app.utils.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=400, detail="Email is already registered")

    if payload.phone:
        existing_phone = db.query(User).filter(User.phone == payload.phone).first()
        if existing_phone:
            raise HTTPException(status_code=400, detail="Phone number is already registered")

    user = User(
        email=payload.email.lower(),
        phone=payload.phone,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_active=True,
        is_verified=(payload.role == "customer"),
    )
    db.add(user)
    db.flush()

    if payload.role == "customer":
        db.add(CustomerProfile(user_id=user.id, city=payload.city or "Bengaluru"))
    elif payload.role == "provider":
        db.add(
            ProviderProfile(
                user_id=user.id,
                business_name=payload.business_name or f"{payload.full_name.strip()} Services",
                city=payload.city or "Bengaluru",
                verification_status="pending",
            )
        )

    record_audit_log(
        db,
        actor_user_id=user.id,
        action="USER_REGISTERED",
        target_type="user",
        target_id=str(user.id),
        ip_address=request.client.host if request.client else None,
        metadata={"role": user.role},
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.role, user.email)
    return TokenResponse(access_token=token, user=UserSummary.model_validate(user))


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    if not user.is_active:
        raise HTTPException(status_code=403, detail="User account is deactivated")

    user.last_login_at = datetime.now(timezone.utc)
    record_audit_log(
        db,
        actor_user_id=user.id,
        action="USER_LOGIN",
        target_type="user",
        target_id=str(user.id),
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.role, user.email)
    return TokenResponse(access_token=token, user=UserSummary.model_validate(user))


@router.post("/logout")
def logout(request: Request, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    record_audit_log(
        db,
        actor_user_id=current_user.id,
        action="USER_LOGOUT",
        target_type="user",
        target_id=str(current_user.id),
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    return {"message": "Logged out successfully"}


@router.get("/me", response_model=UserSummary)
def get_me(current_user: User = Depends(get_current_user)):
    return UserSummary.model_validate(current_user)
