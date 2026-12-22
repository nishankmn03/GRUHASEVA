"""Service categories and household services catalog endpoints."""

from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.services import Service, ServiceCategory
from app.models.users import User
from app.schemas.services import (
    ServiceCategoryCreate,
    ServiceCategoryOut,
    ServiceCreate,
    ServiceOut,
)
from app.utils.security import require_admin

router = APIRouter(prefix="/services", tags=["Services"])


@router.get("/categories", response_model=list[ServiceCategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return (
        db.query(ServiceCategory)
        .filter(ServiceCategory.is_active.is_(True))
        .order_by(ServiceCategory.id.asc())
        .all()
    )


@router.post("/categories", response_model=ServiceCategoryOut, status_code=status.HTTP_201_CREATED)
def create_category(
    payload: ServiceCategoryCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    existing = db.query(ServiceCategory).filter(ServiceCategory.slug == payload.slug).first()
    if existing:
        raise HTTPException(status_code=400, detail="Category slug already exists")
    cat = ServiceCategory(**payload.model_dump())
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


@router.get("", response_model=list[ServiceOut])
def list_services(
    category_slug: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Service, ServiceCategory).join(
        ServiceCategory, Service.category_id == ServiceCategory.id
    ).filter(Service.is_active.is_(True))

    if category_slug:
        query = query.filter(ServiceCategory.slug == category_slug)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            (Service.name.ilike(pattern)) | (Service.description.ilike(pattern))
        )

    rows = query.order_by(Service.id.asc()).all()
    return [
        ServiceOut(
            id=svc.id,
            category_id=svc.category_id,
            category_name=cat.name,
            category_slug=cat.slug,
            name=svc.name,
            slug=svc.slug,
            description=svc.description,
            base_price=svc.base_price,
            estimated_duration_minutes=svc.estimated_duration_minutes,
            is_active=svc.is_active,
        )
        for svc, cat in rows
    ]


@router.post("", response_model=ServiceOut, status_code=status.HTTP_201_CREATED)
def create_service(
    payload: ServiceCreate,
    _admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cat = db.query(ServiceCategory).filter(ServiceCategory.id == payload.category_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Service category not found")
    svc = Service(**payload.model_dump())
    db.add(svc)
    db.commit()
    db.refresh(svc)
    return ServiceOut(
        id=svc.id,
        category_id=svc.category_id,
        category_name=cat.name,
        category_slug=cat.slug,
        name=svc.name,
        slug=svc.slug,
        description=svc.description,
        base_price=svc.base_price,
        estimated_duration_minutes=svc.estimated_duration_minutes,
        is_active=svc.is_active,
    )


@router.get("/{service_id}", response_model=ServiceOut)
def get_service(service_id: int, db: Session = Depends(get_db)):
    row = (
        db.query(Service, ServiceCategory)
        .join(ServiceCategory, Service.category_id == ServiceCategory.id)
        .filter(Service.id == service_id)
        .first()
    )
    if not row:
        raise HTTPException(status_code=404, detail="Service not found")
    svc, cat = row
    return ServiceOut(
        id=svc.id,
        category_id=svc.category_id,
        category_name=cat.name,
        category_slug=cat.slug,
        name=svc.name,
        slug=svc.slug,
        description=svc.description,
        base_price=svc.base_price,
        estimated_duration_minutes=svc.estimated_duration_minutes,
        is_active=svc.is_active,
    )
