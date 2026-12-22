"""Intelligent Service-Provider Recommendation (Rule-Based Baseline + Gradient-Boosted ML)."""

import json
import math
from pathlib import Path
from typing import List, Optional
import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingRegressor
from sklearn.model_selection import train_test_split
from sqlalchemy.orm import Session
from app.models.services import ProviderService, Service, ServiceCategory
from app.models.users import ProviderProfile, User

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "provider_ranker.joblib"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"


def haversine_km(lat1: Optional[float], lon1: Optional[float], lat2: Optional[float], lon2: Optional[float]) -> float:
    if None in (lat1, lon1, lat2, lon2):
        return 5.0  # neutral fallback when coordinates not provided
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return round(2 * r * math.asin(math.sqrt(a)), 2)


def _generate_training_interactions(n_queries: int = 120, candidates_per_query: int = 8):
    """Generate clearly labelled synthetic ranking interactions for offline ranker evaluation."""
    rng = np.random.default_rng(42)
    X_rows = []
    y_rows = []
    q_ids = []
    for q in range(n_queries):
        for _ in range(candidates_per_query):
            cat_match = float(rng.choice([0, 1], p=[0.25, 0.75]))
            rating = float(rng.uniform(3.0, 5.0))
            norm_jobs = float(min(rng.integers(0, 100), 100) / 100.0)
            dist_km = float(rng.uniform(0.5, 20.0))
            price_ratio = float(rng.uniform(0.7, 1.5))
            is_avail = float(rng.choice([0, 1], p=[0.15, 0.85]))
            cancel_rate = float(rng.uniform(0.0, 0.25))
            is_verified = float(rng.choice([0, 1], p=[0.15, 0.85]))

            relevance = (
                2.5 * cat_match
                + 1.6 * ((rating - 3.0) / 2.0)
                + 0.8 * norm_jobs
                + 0.9 * max(0.0, 1.0 - dist_km / 20.0)
                + 0.6 * max(0.0, 1.5 - price_ratio)
                + 0.9 * is_avail
                + 0.7 * is_verified
                - 1.2 * cancel_rate
                + rng.normal(0, 0.15)
            )
            X_rows.append([cat_match, rating, norm_jobs, dist_km, price_ratio, is_avail, cancel_rate, is_verified])
            y_rows.append(float(np.clip(relevance, 0.0, 6.0)))
            q_ids.append(q)
    return np.array(X_rows), np.array(y_rows), np.array(q_ids)


def _ranking_metrics(y_true_groups: List[np.ndarray], y_pred_groups: List[np.ndarray], k: int = 3) -> dict:
    precisions, recalls, aps, ndcgs = [], [], [], []
    for yt, yp in zip(y_true_groups, y_pred_groups):
        threshold = np.median(yt)
        relevant = (yt >= threshold).astype(int)
        order = np.argsort(-yp)
        top_k = relevant[order[:k]]
        precisions.append(float(np.mean(top_k)))
        total_rel = max(int(np.sum(relevant)), 1)
        recalls.append(float(np.sum(top_k) / total_rel))

        hits = 0
        ap_sum = 0.0
        for idx, rel in enumerate(top_k, start=1):
            if rel:
                hits += 1
                ap_sum += hits / idx
        aps.append(ap_sum / min(total_rel, k))

        dcg = sum((2 ** yt[order[i]] - 1) / math.log2(i + 2) for i in range(min(k, len(order))))
        ideal_order = np.argsort(-yt)
        idcg = sum((2 ** yt[ideal_order[i]] - 1) / math.log2(i + 2) for i in range(min(k, len(ideal_order))))
        ndcgs.append(dcg / idcg if idcg > 0 else 1.0)

    return {
        f"precision_at_{k}": round(float(np.mean(precisions)), 4),
        f"recall_at_{k}": round(float(np.mean(recalls)), 4),
        f"map_at_{k}": round(float(np.mean(aps)), 4),
        f"ndcg_at_{k}": round(float(np.mean(ndcgs)), 4),
    }


def train_and_evaluate() -> dict:
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    X, y, q_ids = _generate_training_interactions()
    unique_q = np.unique(q_ids)
    q_train, q_test = train_test_split(unique_q, test_size=0.25, random_state=42)

    train_mask = np.isin(q_ids, q_train)
    test_mask = np.isin(q_ids, q_test)

    model = GradientBoostingRegressor(n_estimators=120, max_depth=3, learning_rate=0.08, random_state=42)
    model.fit(X[train_mask], y[train_mask])
    preds = model.predict(X[test_mask])

    # Baseline rule score for fair comparison
    baseline_preds = (
        2.5 * X[test_mask, 0]
        + 1.5 * (X[test_mask, 1] / 5.0)
        + 0.8 * X[test_mask, 2]
        + 0.7 * (1.0 - np.clip(X[test_mask, 3] / 20.0, 0, 1))
        + 0.8 * X[test_mask, 5]
    )

    yt_groups, ml_groups, base_groups = [], [], []
    test_q_ids = q_ids[test_mask]
    y_test = y[test_mask]
    for q in q_test:
        m = test_q_ids == q
        yt_groups.append(y_test[m])
        ml_groups.append(preds[m])
        base_groups.append(baseline_preds[m])

    metrics = {
        "module": "provider_recommendation",
        "dataset_note": "Synthetic interaction queries (120 queries x 8 candidates) used for offline ranking evaluation",
        "baseline_weighted_rules": _ranking_metrics(yt_groups, base_groups, k=3),
        "gradient_boosted_ranker": _ranking_metrics(yt_groups, ml_groups, k=3),
    }

    joblib.dump(model, MODEL_PATH)
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


_RANKER = None


def _get_ranker():
    global _RANKER
    if _RANKER is not None:
        return _RANKER
    if not MODEL_PATH.exists():
        train_and_evaluate()
    _RANKER = joblib.load(MODEL_PATH)
    return _RANKER


def recommend_providers(
    db: Session,
    category_slug: Optional[str] = None,
    city: Optional[str] = None,
    customer_lat: Optional[float] = None,
    customer_lon: Optional[float] = None,
    mode: str = "ml",
    limit: int = 5,
) -> dict:
    rows = (
        db.query(ProviderProfile, User)
        .join(User, ProviderProfile.user_id == User.id)
        .filter(User.is_active.is_(True))
        .all()
    )
    ranker = _get_ranker() if mode == "ml" else None
    scored = []

    for prov, user in rows:
        if city and prov.city.lower() != city.strip().lower():
            continue

        svc_rows = (
            db.query(ProviderService, Service, ServiceCategory)
            .join(Service, ProviderService.service_id == Service.id)
            .join(ServiceCategory, Service.category_id == ServiceCategory.id)
            .filter(ProviderService.provider_id == prov.id, ProviderService.is_active.is_(True))
            .all()
        )
        cat_match = 1.0 if (not category_slug or any(c.slug == category_slug for _, _, c in svc_rows)) else 0.0
        if category_slug and cat_match == 0.0:
            # Check skills_summary as soft secondary match
            if prov.skills_summary and category_slug in prov.skills_summary.lower():
                cat_match = 0.6
            else:
                continue

        dist = haversine_km(customer_lat, customer_lon, prov.latitude, prov.longitude)
        norm_jobs = min(prov.completed_jobs, 100) / 100.0
        price_ratio = prov.base_hourly_rate / 450.0
        is_avail = 1.0 if prov.is_available else 0.0
        is_verified = 1.0 if prov.verification_status == "approved" else 0.0

        features = np.array([[
            cat_match,
            prov.average_rating,
            norm_jobs,
            dist,
            price_ratio,
            is_avail,
            prov.cancellation_rate,
            is_verified,
        ]])

        if mode == "ml" and ranker is not None:
            score = float(ranker.predict(features)[0])
            algo = "gradient_boosted_ranking"
        else:
            score = (
                2.5 * cat_match
                + 1.5 * (prov.average_rating / 5.0)
                + 0.8 * norm_jobs
                + 0.7 * max(0.0, 1.0 - dist / 20.0)
                + 0.8 * is_avail
                + 0.6 * is_verified
            )
            algo = "weighted_rule_baseline"

        scored.append(
            {
                "provider_id": prov.id,
                "provider_name": user.full_name,
                "business_name": prov.business_name,
                "city": prov.city,
                "average_rating": prov.average_rating,
                "total_reviews": prov.total_reviews,
                "completed_jobs": prov.completed_jobs,
                "base_hourly_rate": prov.base_hourly_rate,
                "estimated_distance_km": dist,
                "score": round(score, 4),
                "ranking_factors": {
                    "category_match": cat_match,
                    "verified": bool(is_verified),
                    "available": bool(is_avail),
                    "distance_km": dist,
                    "rating": prov.average_rating,
                },
            }
        )

    scored.sort(key=lambda x: x["score"], reverse=True)
    return {
        "category": category_slug or "all",
        "algorithm_used": scored[0]["ranking_factors"] and ("gradient_boosted_ranking" if mode == "ml" else "weighted_rule_baseline") if scored else ("gradient_boosted_ranking" if mode == "ml" else "weighted_rule_baseline"),
        "recommendations": scored[:limit],
    }
