"""Predictive Home Maintenance (Rule-Based Intervals + Gradient Boosting Failure Risk)."""

from datetime import date, timedelta
import json
from pathlib import Path
from typing import Optional
import joblib
import numpy as np
from sklearn.ensemble import GradientBoostingClassifier, RandomForestClassifier
from sklearn.metrics import (
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import train_test_split

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "maintenance_predictor.joblib"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"

APPLIANCE_INTERVAL_DAYS = {
    "air_conditioner": 180,
    "washing_machine": 270,
    "refrigerator": 365,
    "water_heater": 300,
    "water_purifier": 180,
    "microwave": 365,
}

APPLIANCE_TYPES = list(APPLIANCE_INTERVAL_DAYS.keys())


def _generate_synthetic_maintenance_data(n_rows: int = 500):
    rng = np.random.default_rng(42)
    X, y = [], []
    for _ in range(n_rows):
        app_idx = int(rng.integers(0, len(APPLIANCE_TYPES)))
        app_type = APPLIANCE_TYPES[app_idx]
        rec_interval = APPLIANCE_INTERVAL_DAYS[app_type]
        age_days = int(rng.integers(90, 3200))
        days_since = int(rng.integers(15, 720))
        usage_hrs = float(rng.uniform(0.5, 14.0))
        past_failures = int(rng.choice([0, 1, 2, 3], p=[0.6, 0.25, 0.1, 0.05]))

        overdue_ratio = days_since / rec_interval
        hazard = (
            0.45 * overdue_ratio
            + 0.25 * (age_days / 2500.0)
            + 0.20 * (usage_hrs / 12.0)
            + 0.30 * past_failures
            + rng.normal(0, 0.12)
        )
        failure_risk = int(hazard >= 0.88)
        X.append([app_idx, age_days, days_since, usage_hrs, past_failures, overdue_ratio])
        y.append(failure_risk)
    return np.array(X), np.array(y)


def train_and_evaluate() -> dict:
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    X, y = _generate_synthetic_maintenance_data()
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, random_state=42, stratify=y
    )

    models = {
        "random_forest": RandomForestClassifier(n_estimators=100, max_depth=6, random_state=42),
        "gradient_boosting": GradientBoostingClassifier(n_estimators=100, max_depth=3, random_state=42),
    }
    comp = {}
    best_name, best_f1, best_model = None, -1.0, None
    for name, mdl in models.items():
        mdl.fit(X_train, y_train)
        preds = mdl.predict(X_test)
        f1 = float(f1_score(y_test, preds, zero_division=0))
        comp[name] = {
            "precision": round(float(precision_score(y_test, preds, zero_division=0)), 4),
            "recall": round(float(recall_score(y_test, preds, zero_division=0)), 4),
            "f1_score": round(f1, 4),
            "confusion_matrix": confusion_matrix(y_test, preds).tolist(),
        }
        if f1 > best_f1:
            best_f1 = f1
            best_name = name
            best_model = mdl

    best_model.fit(X, y)
    joblib.dump({"model": best_model, "model_name": best_name}, MODEL_PATH)

    metrics = {
        "module": "predictive_maintenance",
        "dataset_note": "Synthetic appliance maintenance dataset (500 records) used for reproducible baseline evaluation",
        "selected_model": best_name,
        "model_comparison": comp,
    }
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


_CACHE = None


def _get_model():
    global _CACHE
    if _CACHE is not None:
        return _CACHE
    if not MODEL_PATH.exists():
        train_and_evaluate()
    _CACHE = joblib.load(MODEL_PATH)
    return _CACHE


def predict_appliance_maintenance(
    appliance_type: str,
    installation_date: date,
    usage_hours_per_day: float,
    last_serviced_date: Optional[date] = None,
    past_failures: int = 0,
) -> dict:
    today = date.today()
    app_key = appliance_type.lower().strip()
    app_idx = APPLIANCE_TYPES.index(app_key) if app_key in APPLIANCE_TYPES else 0
    rec_interval = APPLIANCE_INTERVAL_DAYS.get(app_key, 240)

    age_days = max((today - installation_date).days, 1)
    ref_date = last_serviced_date or installation_date
    days_since = max((today - ref_date).days, 0)
    overdue_ratio = days_since / rec_interval

    artifact = _get_model()
    model = artifact["model"]
    feats = np.array([[app_idx, age_days, days_since, usage_hours_per_day, past_failures, overdue_ratio]])
    risk_prob = float(model.predict_proba(feats)[0][1])

    if risk_prob >= 0.70 or overdue_ratio >= 1.15:
        risk_level = "high"
        days_until = 7
    elif risk_prob >= 0.40 or overdue_ratio >= 0.80:
        risk_level = "medium"
        days_until = 21
    else:
        risk_level = "low"
        days_until = max(int(rec_interval - days_since), 30)

    suggested_date = today + timedelta(days=days_until)
    recommendation = (
        f"{appliance_type.replace('_', ' ').title()} is {days_since} days since last service "
        f"(recommended interval: {rec_interval} days, usage: {usage_hours_per_day:.1f} hrs/day). "
        f"Schedule preventive inspection by {suggested_date.isoformat()}."
    )

    return {
        "failure_risk_score": round(risk_prob, 4),
        "risk_level": risk_level,
        "suggested_maintenance_date": suggested_date.isoformat(),
        "recommendation": recommendation,
        "model_used": f"{artifact['model_name']} + rule_interval_hybrid",
    }
