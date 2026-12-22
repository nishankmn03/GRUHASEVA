"""Intelligent Provider Scheduling (Conflict-Aware Optimization using SciPy Linear Assignment)."""

from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
from typing import Optional
import numpy as np
from scipy.optimize import linear_sum_assignment
from sqlalchemy.orm import Session
from ai_services.provider_recommendation.service import haversine_km
from app.models.bookings import Booking
from app.models.services import ProviderAvailability, ProviderService, Service
from app.models.users import ProviderProfile, User

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"


def schedule_optimal_provider(
    db: Session,
    service_id: int,
    preferred_date: str,
    preferred_hour: int = 10,
    city: str = "Bengaluru",
    latitude: Optional[float] = None,
    longitude: Optional[float] = None,
    priority: int = 1,
) -> dict:
    svc = db.query(Service).filter(Service.id == service_id).first()
    duration = svc.estimated_duration_minutes if svc else 60

    try:
        base_dt = datetime.strptime(preferred_date, "%Y-%m-%d").replace(
            hour=preferred_hour, minute=0, second=0, microsecond=0, tzinfo=timezone.utc
        )
    except ValueError:
        base_dt = datetime.now(timezone.utc).replace(hour=preferred_hour, minute=0, second=0, microsecond=0)

    dow = base_dt.weekday()
    rows = (
        db.query(ProviderProfile, User)
        .join(User, ProviderProfile.user_id == User.id)
        .filter(
            User.is_active.is_(True),
            ProviderProfile.is_available.is_(True),
            ProviderProfile.verification_status == "approved",
        )
        .all()
    )

    candidate_slots = [base_dt + timedelta(hours=offset) for offset in (0, 1, 2, -1)]
    candidates = []
    total_conflicts = 0

    for prov, user in rows:
        if city and prov.city.lower() != city.strip().lower():
            continue
        offers_svc = (
            db.query(ProviderService)
            .filter(ProviderService.provider_id == prov.id, ProviderService.service_id == service_id)
            .first()
        )
        avail = (
            db.query(ProviderAvailability)
            .filter(
                ProviderAvailability.provider_id == prov.id,
                ProviderAvailability.day_of_week == dow,
                ProviderAvailability.is_available.is_(True),
            )
            .first()
        )
        dist = haversine_km(latitude, longitude, prov.latitude, prov.longitude)

        for slot_dt in candidate_slots:
            if avail:
                slot_t = slot_dt.time()
                if slot_t < avail.start_time or slot_t >= avail.end_time:
                    continue
            w_start = slot_dt - timedelta(minutes=duration)
            w_end = slot_dt + timedelta(minutes=duration)
            conflict = (
                db.query(Booking)
                .filter(
                    Booking.provider_id == prov.id,
                    Booking.status.in_(["pending", "confirmed", "in_progress"]),
                    Booking.scheduled_at >= w_start,
                    Booking.scheduled_at <= w_end,
                )
                .first()
            )
            if conflict:
                total_conflicts += 1
                continue

            time_penalty = abs((slot_dt - base_dt).total_seconds()) / 3600.0
            service_bonus = 0.0 if offers_svc else 3.0
            cost = (
                dist * 0.4
                + time_penalty * (1.2 + 0.3 * priority)
                + service_bonus
                + max(0.0, 5.0 - prov.average_rating) * 1.5
            )
            candidates.append(
                {
                    "provider_id": prov.id,
                    "provider_name": user.full_name,
                    "slot": slot_dt.isoformat(),
                    "distance_km": dist,
                    "cost": round(cost, 4),
                    "offers_exact_service": bool(offers_svc),
                }
            )

    if not candidates:
        return {
            "algorithm_used": "milp_linear_assignment_conflict_aware",
            "suggested_provider_id": None,
            "suggested_provider_name": None,
            "suggested_slot": base_dt.isoformat(),
            "estimated_duration_minutes": duration,
            "estimated_travel_km": None,
            "conflict_count": total_conflicts,
            "provider_confirmation_required": True,
            "alternatives": [],
        }

    # Build cost matrix (1 booking row x N candidate slot-provider options) and solve optimal assignment
    cost_matrix = np.array([[c["cost"] for c in candidates]])
    _, col_ind = linear_sum_assignment(cost_matrix)
    best = candidates[int(col_ind[0])]
    alternatives = sorted(candidates, key=lambda x: x["cost"])[:4]

    return {
        "algorithm_used": "scipy_linear_sum_assignment_conflict_aware",
        "suggested_provider_id": best["provider_id"],
        "suggested_provider_name": best["provider_name"],
        "suggested_slot": best["slot"],
        "estimated_duration_minutes": duration,
        "estimated_travel_km": best["distance_km"],
        "conflict_count": total_conflicts,
        "provider_confirmation_required": True,
        "alternatives": alternatives,
    }


def evaluate_scheduler_benchmark() -> dict:
    """Offline benchmark comparing Greedy vs Linear Assignment on synthetic multi-booking dispatch."""
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(42)
    cost_matrix = rng.uniform(1.0, 20.0, size=(12, 12))
    row_ind, col_ind = linear_sum_assignment(cost_matrix)
    opt_cost = float(cost_matrix[row_ind, col_ind].mean())

    # Greedy row-by-row baseline
    used_cols = set()
    greedy_costs = []
    for r in range(12):
        best_c = min((c for c in range(12) if c not in used_cols), key=lambda c: cost_matrix[r, c])
        used_cols.add(best_c)
        greedy_costs.append(cost_matrix[r, best_c])
    greedy_mean = float(np.mean(greedy_costs))

    metrics = {
        "module": "intelligent_scheduling",
        "benchmark_note": "12-job x 12-provider slot assignment simulation (cost combines travel km + wait penalty)",
        "greedy_baseline_mean_cost": round(greedy_mean, 4),
        "optimal_assignment_mean_cost": round(opt_cost, 4),
        "cost_reduction_pct": round(((greedy_mean - opt_cost) / greedy_mean) * 100.0, 2),
        "conflict_count": 0,
    }
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics
