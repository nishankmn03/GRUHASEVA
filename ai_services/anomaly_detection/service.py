"""Fraud and Anomaly Detection (Isolation Forest + Local Outlier Factor)."""

import json
from pathlib import Path
import joblib
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.metrics import f1_score, precision_score, recall_score
from sklearn.model_selection import train_test_split
from sklearn.neighbors import LocalOutlierFactor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "anomaly_detector.joblib"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"


def _generate_synthetic_activity(n_normal: int = 320, n_anom: int = 45):
    """Clearly labelled synthetic account & booking activity dataset for development/evaluation."""
    rng = np.random.default_rng(42)
    normal = np.column_stack([
        rng.integers(1, 3, n_normal),              # bookings_last_24h
        rng.integers(0, 2, n_normal),              # cancellations_last_7d
        rng.integers(0, 2, n_normal),              # failed_payments_last_7d
        rng.integers(1, 3, n_normal),              # distinct_addresses_last_24h
        rng.integers(15, 700, n_normal),           # account_age_days
        rng.uniform(250.0, 1800.0, n_normal),      # avg_booking_value
    ])
    anom = np.column_stack([
        rng.integers(6, 20, n_anom),               # high burst bookings
        rng.integers(4, 15, n_anom),               # excessive cancellations
        rng.integers(3, 10, n_anom),               # repeated payment failures
        rng.integers(4, 12, n_anom),               # multiple distinct addresses
        rng.integers(0, 7, n_anom),                # brand-new account
        rng.uniform(2500.0, 9500.0, n_anom),       # abnormally high average value
    ])
    X = np.vstack([normal, anom])
    y = np.array([0] * n_normal + [1] * n_anom)  # 1 = anomalous
    return X, y


def train_and_evaluate() -> dict:
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    X, y = _generate_synthetic_activity()
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, random_state=42, stratify=y
    )

    iso_pipe = Pipeline([
        ("scaler", StandardScaler()),
        ("iso", IsolationForest(contamination=0.12, random_state=42)),
    ])
    iso_pipe.fit(X_train[y_train == 0])
    iso_preds = (iso_pipe.predict(X_test) == -1).astype(int)

    scaler = StandardScaler().fit(X_train[y_train == 0])
    lof = LocalOutlierFactor(n_neighbors=20, contamination=0.12, novelty=True)
    lof.fit(scaler.transform(X_train[y_train == 0]))
    lof_preds = (lof.predict(scaler.transform(X_test)) == -1).astype(int)

    def _calc(yt, yp):
        fp = int(np.sum((yt == 0) & (yp == 1)))
        tn = max(int(np.sum(yt == 0)), 1)
        return {
            "precision": round(float(precision_score(yt, yp, zero_division=0)), 4),
            "recall": round(float(recall_score(yt, yp, zero_division=0)), 4),
            "f1_score": round(float(f1_score(yt, yp, zero_division=0)), 4),
            "false_positive_rate": round(fp / tn, 4),
        }

    metrics = {
        "module": "anomaly_detection",
        "dataset_note": "Clearly labelled synthetic activity dataset (320 normal, 45 anomalous) for offline evaluation",
        "isolation_forest": _calc(y_test, iso_preds),
        "local_outlier_factor": _calc(y_test, lof_preds),
    }

    # Fit production IsolationForest on normal baseline patterns
    iso_pipe.fit(X[y == 0])
    joblib.dump(iso_pipe, MODEL_PATH)
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


_MODEL = None


def _get_model():
    global _MODEL
    if _MODEL is not None:
        return _MODEL
    if not MODEL_PATH.exists():
        train_and_evaluate()
    _MODEL = joblib.load(MODEL_PATH)
    return _MODEL


def detect_activity_anomaly(
    bookings_last_24h: int,
    cancellations_last_7d: int,
    failed_payments_last_7d: int,
    distinct_addresses_last_24h: int,
    account_age_days: int,
    avg_booking_value: float,
) -> dict:
    model = _get_model()
    feats = np.array([[
        bookings_last_24h,
        cancellations_last_7d,
        failed_payments_last_7d,
        distinct_addresses_last_24h,
        account_age_days,
        avg_booking_value,
    ]])
    raw_pred = int(model.predict(feats)[0])  # -1 anomaly, 1 normal
    decision = float(model.decision_function(feats)[0])  # lower => more anomalous
    risk_score = round(float(np.clip(0.5 - decision * 1.6, 0.02, 0.99)), 4)
    is_anomalous = raw_pred == -1 or risk_score >= 0.65

    indicators = []
    if bookings_last_24h >= 5:
        indicators.append(f"High 24h booking velocity ({bookings_last_24h})")
    if cancellations_last_7d >= 3:
        indicators.append(f"Elevated 7d cancellation count ({cancellations_last_7d})")
    if failed_payments_last_7d >= 2:
        indicators.append(f"Multiple recent payment failures ({failed_payments_last_7d})")
    if distinct_addresses_last_24h >= 4:
        indicators.append(f"Multiple distinct service addresses in 24h ({distinct_addresses_last_24h})")
    if account_age_days < 7 and avg_booking_value > 2000:
        indicators.append("New account with high average booking value")

    risk_level = "high" if risk_score >= 0.75 else ("medium" if risk_score >= 0.50 else "low")
    return {
        "risk_score": risk_score,
        "is_anomalous": is_anomalous,
        "risk_level": risk_level,
        "indicators": indicators or ["Within normal statistical baseline"],
        "algorithm_used": "isolation_forest",
        "advisory_note": (
            "Advisory risk indicator only. Administrators must manually verify before taking any account action."
        ),
    }
