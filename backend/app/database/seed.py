"""Idempotent database seed script for local development and testing."""

from datetime import date, datetime, time, timedelta, timezone
import random
from sqlalchemy.orm import Session
from app.models import (
    Appliance,
    AuditLog,
    Booking,
    BookingStatusHistory,
    CustomerProfile,
    Location,
    MaintenanceRecord,
    MaintenanceReminder,
    Notification,
    Payment,
    ProviderAvailability,
    ProviderProfile,
    ProviderService,
    ProviderVerification,
    Review,
    Service,
    ServiceCategory,
    Transaction,
    User,
)
from app.utils.security import hash_password


CATEGORIES_DATA = [
    ("Plumbing", "plumbing", "Pipe leaks, tap installations, drain cleaning, and bathroom fittings", "droplets"),
    ("Electrical", "electrical", "Wiring repairs, MCB/switchboard issues, fan & lighting setup", "zap"),
    ("Carpentry", "carpentry", "Door hinges, wardrobe repairs, modular furniture assembly", "hammer"),
    ("Appliance Repair", "appliance_repair", "AC, refrigerator, washing machine, microwave & geyser repair", "cpu"),
    ("Painting", "painting", "Interior wall painting, waterproofing, dampness & crack putty", "paintbrush"),
    ("Cleaning", "cleaning", "Deep home cleaning, kitchen degreasing, sofa & bathroom sanitization", "sparkles"),
    ("Pest Control", "pest_control", "Cockroach, termite, rodent & mosquito treatment", "bug"),
    ("General Maintenance", "general_maintenance", "Handyman tasks, wall mounting, minor masonry & sealing", "wrench"),
]

SERVICES_DATA = [
    ("plumbing", "Tap & Mixer Repair", "tap-mixer-repair", "Fix leaking taps, angle valves, and basin mixers.", 299.0, 45),
    ("plumbing", "Drain & Pipe Unclogging", "drain-pipe-unclogging", "Clear kitchen sink, floor trap, and bathroom blockages.", 499.0, 60),
    ("electrical", "Switchboard & MCB Repair", "switchboard-mcb-repair", "Diagnose tripping breakers, burnt sockets, and wiring faults.", 349.0, 60),
    ("electrical", "Ceiling Fan & Light Installation", "fan-light-installation", "Install or replace ceiling fans, LED panels, and tube lights.", 299.0, 45),
    ("carpentry", "Door Lock & Hinge Repair", "door-lock-hinge-repair", "Align sagging doors, fix jammed locks, and replace hinges.", 399.0, 60),
    ("carpentry", "Furniture Assembly & Repair", "furniture-assembly-repair", "Assemble beds, tables, shelves, and fix loose joints.", 599.0, 90),
    ("appliance_repair", "AC Service & Gas Check", "ac-service-gas-check", "Split/window AC filter cleaning, coil wash, and cooling inspection.", 699.0, 75),
    ("appliance_repair", "Washing Machine & Fridge Repair", "washing-machine-fridge-repair", "Troubleshoot spin, drain, compressor, and thermostat issues.", 549.0, 75),
    ("painting", "Wall Crack Filling & Touch-up", "wall-crack-touchup", "Putty filling, sanding, and localized wall repainting.", 899.0, 120),
    ("painting", "Waterproofing & Damp Treatment", "waterproofing-damp-treatment", "Anti-damp primer and elastomeric sealant for ceiling/wall seepage.", 1499.0, 150),
    ("cleaning", "Full Bathroom Deep Cleaning", "bathroom-deep-cleaning", "Descaling tiles, sanitaryware sanitization, and exhaust cleaning.", 599.0, 90),
    ("cleaning", "Kitchen Chimney & Degreasing", "kitchen-degreasing", "Deep oil-stain removal for hob, chimney filter, and cabinets.", 799.0, 120),
    ("pest_control", "General Cockroach & Ant Control", "cockroach-ant-control", "Odorless gel & spray treatment for kitchen and utility areas.", 899.0, 60),
    ("pest_control", "Termite Inspection & Barrier", "termite-barrier-treatment", "Woodwork inspection and localized anti-termite drilling treatment.", 1599.0, 120),
    ("general_maintenance", "TV & Wall Shelf Mounting", "tv-wall-mounting", "Precision drilling and level mounting for TVs and heavy racks.", 399.0, 45),
    ("general_maintenance", "Balcony & Window Sealing", "balcony-window-sealing", "Silicone weatherproofing and gap sealing for sliding windows.", 499.0, 60),
]


def seed_database(db: Session) -> None:
    """Populate initial demo data if database has no users yet."""
    if db.query(User).first() is not None:
        return

    now = datetime.now(timezone.utc)

    # 1. Categories & Services
    cat_map = {}
    for name, slug, desc, icon in CATEGORIES_DATA:
        cat = ServiceCategory(name=name, slug=slug, description=desc, icon_name=icon)
        db.add(cat)
        db.flush()
        cat_map[slug] = cat

    service_map = {}
    for cat_slug, name, slug, desc, price, duration in SERVICES_DATA:
        svc = Service(
            category_id=cat_map[cat_slug].id,
            name=name,
            slug=slug,
            description=desc,
            base_price=price,
            estimated_duration_minutes=duration,
        )
        db.add(svc)
        db.flush()
        service_map[slug] = svc

    # 2. Admin
    admin = User(
        email="admin@gruhaseva.in",
        phone="9900000001",
        full_name="GruhaSeva Operations Admin",
        password_hash=hash_password("Admin@123"),
        role="admin",
        is_verified=True,
    )
    db.add(admin)
    db.flush()

    # 3. Customers
    customers_spec = [
        ("ananya@gruhaseva.in", "9845011111", "Ananya Sharma", "14, 4th Cross, Indiranagar", "Bengaluru", "560038", 12.9784, 77.6408),
        ("rohan@gruhaseva.in", "9845022222", "Rohan Kulkarni", "202 Lakeview Apt, Koramangala", "Bengaluru", "560034", 12.9352, 77.6245),
        ("kavya@gruhaseva.in", "9845033333", "Kavya Nair", "88 Palm Grove, Jayanagar", "Bengaluru", "560041", 12.9308, 77.5838),
    ]
    customers = []
    customer_pw_hash = hash_password("Customer@123")
    for email, phone, name, addr, city, pin, lat, lon in customers_spec:
        u = User(
            email=email,
            phone=phone,
            full_name=name,
            password_hash=customer_pw_hash,
            role="customer",
            is_verified=True,
        )
        db.add(u)
        db.flush()
        db.add(
            CustomerProfile(
                user_id=u.id,
                default_address=addr,
                city=city,
                state="Karnataka",
                postal_code=pin,
            )
        )
        db.add(
            Location(
                user_id=u.id,
                label="Home",
                address_line1=addr,
                city=city,
                state="Karnataka",
                postal_code=pin,
                latitude=lat,
                longitude=lon,
                is_default=True,
                location_consent=True,
            )
        )
        customers.append(u)

    # 4. Providers
    providers_spec = [
        ("ramesh.plumbing@gruhaseva.in", "9740011111", "Ramesh Gowda", "Gowda Rapid Plumbing", "10+ years resolving residential pipe & sanitary leaks", "plumbing, general_maintenance", 10, 349.0, "approved", 4.8, 42, 68, 12.9716, 77.6300, ["tap-mixer-repair", "drain-pipe-unclogging", "balcony-window-sealing"]),
        ("suresh.electrical@gruhaseva.in", "9740022222", "Suresh Babu", "VoltCare Home Electricals", "Licensed domestic electrician for MCB, wiring & inverters", "electrical, appliance_repair", 8, 399.0, "approved", 4.9, 51, 84, 12.9610, 77.6380, ["switchboard-mcb-repair", "fan-light-installation"]),
        ("mahesh.carpentry@gruhaseva.in", "9740033333", "Mahesh Acharya", "Acharya Woodcraft & Fix", "Precision door alignment, modular hardware & woodwork", "carpentry, general_maintenance", 12, 449.0, "approved", 4.7, 29, 53, 12.9380, 77.6150, ["door-lock-hinge-repair", "furniture-assembly-repair", "tv-wall-mounting"]),
        ("deepak.appliance@gruhaseva.in", "9740044444", "Deepak Verma", "CoolHome Appliance Care", "Certified AC, washing machine & refrigerator technician", "appliance_repair, electrical", 7, 549.0, "approved", 4.6, 36, 61, 12.9450, 77.5950, ["ac-service-gas-check", "washing-machine-fridge-repair", "switchboard-mcb-repair"]),
        ("priya.painting@gruhaseva.in", "9740055555", "Priya Deshmukh", "ShieldCoat Interiors", "Waterproofing, damp remediation, and interior finishes", "painting, cleaning", 6, 699.0, "approved", 4.8, 22, 34, 12.9270, 77.5880, ["wall-crack-touchup", "waterproofing-damp-treatment", "bathroom-deep-cleaning"]),
        ("lakshmi.cleaning@gruhaseva.in", "9740066666", "Lakshmi Devi", "SparkleNest Home Care", "Eco-safe deep cleaning & pest barrier specialists", "cleaning, pest_control", 5, 499.0, "pending", 4.4, 8, 11, 12.9820, 77.6500, ["bathroom-deep-cleaning", "kitchen-degreasing", "cockroach-ant-control", "termite-barrier-treatment"]),
    ]

    providers = []
    provider_pw_hash = hash_password("Provider@123")
    for email, phone, name, biz, bio, skills, exp, rate, ver_status, rating, rev_cnt, jobs, lat, lon, svc_slugs in providers_spec:
        u = User(
            email=email,
            phone=phone,
            full_name=name,
            password_hash=provider_pw_hash,
            role="provider",
            is_verified=(ver_status == "approved"),
        )
        db.add(u)
        db.flush()
        p = ProviderProfile(
            user_id=u.id,
            business_name=biz,
            bio=bio,
            skills_summary=skills,
            years_experience=exp,
            base_hourly_rate=rate,
            city="Bengaluru",
            service_radius_km=18.0,
            latitude=lat,
            longitude=lon,
            verification_status=ver_status,
            is_available=True,
            average_rating=rating,
            total_reviews=rev_cnt,
            completed_jobs=jobs,
            cancellation_rate=0.03,
        )
        db.add(p)
        db.flush()
        db.add(
            ProviderVerification(
                provider_id=p.id,
                document_type="Aadhaar / Trade License",
                document_number_masked="XXXX-XXXX-4821",
                status=ver_status,
                reviewed_by_admin_id=admin.id if ver_status == "approved" else None,
                review_notes="Verified during initial onboarding" if ver_status == "approved" else None,
                reviewed_at=now if ver_status == "approved" else None,
            )
        )
        for day in range(6):  # Mon-Sat
            db.add(
                ProviderAvailability(
                    provider_id=p.id,
                    day_of_week=day,
                    start_time=time(9, 0),
                    end_time=time(19, 0),
                    is_available=True,
                )
            )
        for slug in svc_slugs:
            svc = service_map[slug]
            db.add(
                ProviderService(
                    provider_id=p.id,
                    service_id=svc.id,
                    custom_price=svc.base_price,
                    custom_description=svc.description,
                )
            )
        providers.append((u, p, svc_slugs))

    db.flush()

    # 5. Seed Historical Bookings (for Demand Forecasting, Analytics & Recommendations)
    rng = random.Random(42)
    all_services = list(service_map.values())
    for idx in range(72):
        days_ago = 60 - int(idx * (60 / 72))
        sched_dt = (now - timedelta(days=days_ago)).replace(hour=rng.choice([9, 11, 14, 16]), minute=0, second=0, microsecond=0)
        cust = customers[idx % len(customers)]
        prov_u, prov_p, prov_slugs = providers[idx % 5]  # verified providers
        svc = service_map[prov_slugs[idx % len(prov_slugs)]]
        status = "completed" if days_ago > 1 else rng.choice(["confirmed", "pending"])
        if idx % 14 == 0 and days_ago > 3:
            status = "cancelled"

        b = Booking(
            booking_code=f"GS-{2026000 + idx}",
            customer_id=cust.id,
            provider_id=prov_p.id,
            service_id=svc.id,
            service_address="14, 4th Cross, Indiranagar, Bengaluru",
            city="Bengaluru",
            scheduled_at=sched_dt,
            estimated_duration_minutes=svc.estimated_duration_minutes,
            status=status,
            issue_description=f"Scheduled {svc.name.lower()} request",
            quoted_price=svc.base_price,
            final_price=svc.base_price if status == "completed" else None,
            created_at=sched_dt - timedelta(days=1),
        )
        db.add(b)
        db.flush()
        db.add(
            BookingStatusHistory(
                booking_id=b.id,
                from_status=None,
                to_status="pending",
                changed_by_user_id=cust.id,
                notes="Booking created",
                changed_at=sched_dt - timedelta(days=1),
            )
        )
        if status == "completed":
            db.add(
                BookingStatusHistory(
                    booking_id=b.id,
                    from_status="pending",
                    to_status="completed",
                    changed_by_user_id=prov_u.id,
                    notes="Service completed satisfactorily",
                    changed_at=sched_dt + timedelta(hours=1),
                )
            )
            pay = Payment(
                booking_id=b.id,
                customer_id=cust.id,
                amount=svc.base_price,
                payment_method=rng.choice(["upi", "card_token", "netbanking"]),
                payment_status="paid",
                gateway_reference=f"PAY-GS-{2026000 + idx}",
                paid_at=sched_dt + timedelta(hours=2),
            )
            db.add(pay)
            db.flush()
            fee = round(svc.base_price * 0.12, 2)
            db.add(
                Transaction(
                    payment_id=pay.id,
                    transaction_ref=f"TXN-GS-{2026000 + idx}",
                    transaction_type="charge",
                    amount=svc.base_price,
                    platform_fee=fee,
                    provider_payout=round(svc.base_price - fee, 2),
                    status="success",
                )
            )
            if idx % 2 == 0:
                db.add(
                    Review(
                        booking_id=b.id,
                        customer_id=cust.id,
                        provider_id=prov_p.id,
                        rating=rng.choice([4, 5, 5]),
                        comment=rng.choice([
                            "Prompt arrival and clean workmanship.",
                            "Diagnosed the issue quickly and fixed it properly.",
                            "Polite professional, transparent pricing.",
                        ]),
                    )
                )

    # 6. Appliances & Predictive Maintenance Records for primary demo customer
    app1 = Appliance(
        customer_id=customers[0].id,
        name="Living Room Split AC",
        appliance_type="air_conditioner",
        brand="Daikin",
        model_number="FTKF50TV",
        installation_date=date.today() - timedelta(days=950),
        usage_hours_per_day=8.5,
        last_serviced_date=date.today() - timedelta(days=240),
        condition_status="attention_needed",
    )
    app2 = Appliance(
        customer_id=customers[0].id,
        name="Kitchen Front-Load Washer",
        appliance_type="washing_machine",
        brand="Bosch",
        model_number="WAJ2416WIN",
        installation_date=date.today() - timedelta(days=620),
        usage_hours_per_day=2.0,
        last_serviced_date=date.today() - timedelta(days=90),
        condition_status="good",
    )
    app3 = Appliance(
        customer_id=customers[0].id,
        name="Master Bath Storage Geyser",
        appliance_type="water_heater",
        brand="AO Smith",
        model_number="HSE-HAS-25",
        installation_date=date.today() - timedelta(days=1200),
        usage_hours_per_day=3.0,
        last_serviced_date=date.today() - timedelta(days=390),
        condition_status="due_soon",
    )
    db.add_all([app1, app2, app3])
    db.flush()

    db.add(
        MaintenanceRecord(
            appliance_id=app1.id,
            customer_id=customers[0].id,
            service_type="AC Filter & Coil Jet Wash",
            performed_date=date.today() - timedelta(days=240),
            technician_notes="Cleaned condenser fins; refrigerant pressure normal.",
            cost=699.0,
            had_failure=False,
        )
    )
    db.add(
        MaintenanceReminder(
            appliance_id=app1.id,
            customer_id=customers[0].id,
            suggested_date=date.today() + timedelta(days=7),
            risk_level="high",
            risk_score=0.78,
            recommendation_text="240 days since last AC service with 8.5 hrs/day usage. Schedule coil cleaning soon.",
        )
    )

    db.add(
        Notification(
            user_id=customers[0].id,
            title="Preventive AC Maintenance Due",
            message="Your Living Room Split AC is due for seasonal service within 7 days.",
            notification_type="maintenance",
            reference_id=app1.id,
        )
    )
    db.add(
        AuditLog(
            actor_user_id=admin.id,
            action="SYSTEM_SEED",
            target_type="database",
            target_id="initial",
            metadata_json='{"note": "Seeded initial demo records for development"}',
        )
    )

    db.commit()
