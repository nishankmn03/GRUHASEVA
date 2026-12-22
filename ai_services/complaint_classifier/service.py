"""Inference service for NLP Household Complaint Classification."""

import json
from pathlib import Path
from typing import Optional
import joblib
from ai_services.complaint_classifier.dataset import CATEGORY_DISPLAY
from ai_services.complaint_classifier.train import (
    METRICS_PATH,
    MODEL_PATH,
    normalize_text,
    train_and_evaluate,
)

_CACHED_ARTIFACT = None
CONFIDENCE_THRESHOLD = 0.40


def _load_model():
    global _CACHED_ARTIFACT
    if _CACHED_ARTIFACT is not None:
        return _CACHED_ARTIFACT
    if not MODEL_PATH.exists():
        train_and_evaluate()
    _CACHED_ARTIFACT = joblib.load(MODEL_PATH)
    return _CACHED_ARTIFACT


def classify_complaint_text(text: str, additional_info: Optional[str] = None) -> dict:
    artifact = _load_model()
    pipeline = artifact["pipeline"]
    model_name = artifact["model_name"]

    combined = f"{text} {additional_info or ''}".strip()
    cleaned = normalize_text(combined)

    probs = pipeline.predict_proba([cleaned])[0]
    classes = list(pipeline.classes_)
    ranked = sorted(zip(classes, probs), key=lambda x: x[1], reverse=True)

    best_slug, best_prob = ranked[0]
    confidence = round(float(best_prob), 4)

    return {
        "predicted_category": CATEGORY_DISPLAY.get(best_slug, best_slug),
        "category_slug": best_slug,
        "confidence": confidence,
        "requires_manual_selection": confidence < CONFIDENCE_THRESHOLD,
        "top_predictions": [
            {
                "category_slug": slug,
                "category_name": CATEGORY_DISPLAY.get(slug, slug),
                "probability": round(float(p), 4),
            }
            for slug, p in ranked[:3]
        ],
        "model_used": model_name,
    }


def get_complaint_metrics() -> dict:
    if not METRICS_PATH.exists():
        return train_and_evaluate()
    return json.loads(METRICS_PATH.read_text(encoding="utf-8"))
