"""Computer Vision Household Damage Classification (OpenCV feature extraction + Neural MLP)."""

import json
from pathlib import Path
import cv2
import joblib
import numpy as np
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import train_test_split
from sklearn.neural_network import MLPClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "damage_classifier.joblib"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"

DAMAGE_CLASSES = [
    "wall_cracks",
    "water_leakage",
    "electrical_damage",
    "furniture_damage",
    "appliance_damage",
]

DAMAGE_TO_SERVICE = {
    "wall_cracks": ("Painting", "painting"),
    "water_leakage": ("Plumbing", "plumbing"),
    "electrical_damage": ("Electrical", "electrical"),
    "furniture_damage": ("Carpentry", "carpentry"),
    "appliance_damage": ("Appliance Repair", "appliance_repair"),
}


def extract_cv_features(img_bgr: np.ndarray) -> np.ndarray:
    """Extract deterministic computer vision features (color, HSV, edges, texture)."""
    resized = cv2.resize(img_bgr, (128, 128))
    hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)
    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)

    # Color channel means & stds
    bgr_mean = resized.mean(axis=(0, 1)) / 255.0
    bgr_std = resized.std(axis=(0, 1)) / 255.0
    hsv_mean = hsv.mean(axis=(0, 1)) / 255.0
    hsv_std = hsv.std(axis=(0, 1)) / 255.0

    # Hue & Saturation coarse histograms
    h_hist = cv2.calcHist([hsv], [0], None, [8], [0, 180]).flatten()
    h_hist = h_hist / (h_hist.sum() + 1e-6)
    s_hist = cv2.calcHist([hsv], [1], None, [4], [0, 256]).flatten()
    s_hist = s_hist / (s_hist.sum() + 1e-6)

    # Edge & crack density (Canny + Sobel orientation)
    edges = cv2.Canny(gray, 60, 160)
    edge_density = np.array([edges.mean() / 255.0])
    gx = cv2.Sobel(gray, cv2.CV_64F, 1, 0, ksize=3)
    gy = cv2.Sobel(gray, cv2.CV_64F, 0, 1, ksize=3)
    sobel_stats = np.array([
        np.mean(np.abs(gx)) / 255.0,
        np.mean(np.abs(gy)) / 255.0,
        cv2.Laplacian(gray, cv2.CV_64F).var() / 5000.0,
    ])

    # Dark / scorch pixel ratio & blue-cyan wetness ratio
    dark_ratio = np.array([float(np.mean(gray < 45))])
    blue_dom = np.array([float(np.mean((resized[:, :, 0].astype(int) - resized[:, :, 2].astype(int)) > 18))])

    return np.concatenate([
        bgr_mean, bgr_std, hsv_mean, hsv_std, h_hist, s_hist, edge_density, sobel_stats, dark_ratio, blue_dom
    ])


def _synthesize_damage_image(cls_name: str, rng: np.random.Generator) -> np.ndarray:
    """Synthesize clearly labelled procedural damage textures for reproducible baseline training."""
    img = np.full((128, 128, 3), 215, dtype=np.uint8)
    noise = rng.integers(-15, 16, size=(128, 128, 3))
    img = np.clip(img.astype(int) + noise, 0, 255).astype(np.uint8)

    if cls_name == "wall_cracks":
        img[:] = np.clip(np.array([220, 222, 228]) + rng.integers(-12, 12, (128, 128, 3)), 0, 255)
        x, y = int(rng.integers(15, 45)), int(rng.integers(10, 40))
        for _ in range(14):
            nx = int(np.clip(x + rng.integers(3, 12), 0, 127))
            ny = int(np.clip(y + rng.integers(-6, 12), 0, 127))
            cv2.line(img, (x, y), (nx, ny), (45, 45, 50), int(rng.integers(1, 3)))
            x, y = nx, ny
    elif cls_name == "water_leakage":
        img[:] = np.clip(np.array([210, 195, 175]) + rng.integers(-10, 10, (128, 128, 3)), 0, 255)
        cx, cy = int(rng.integers(40, 88)), int(rng.integers(40, 88))
        cv2.circle(img, (cx, cy), int(rng.integers(24, 42)), (185, 145, 95), -1)
        cv2.circle(img, (cx, cy), int(rng.integers(14, 24)), (165, 120, 75), -1)
        img = cv2.GaussianBlur(img, (11, 11), 0)
    elif cls_name == "electrical_damage":
        img[:] = np.clip(np.array([195, 195, 200]) + rng.integers(-10, 10, (128, 128, 3)), 0, 255)
        cv2.rectangle(img, (34, 34), (94, 94), (210, 210, 210), -1)
        cv2.circle(img, (64, 64), int(rng.integers(16, 28)), (25, 22, 28), -1)
        cv2.line(img, (50, 64), (82, 42), (35, 35, 95), 2)
    elif cls_name == "furniture_damage":
        img[:] = np.clip(np.array([65, 115, 165]) + rng.integers(-14, 14, (128, 128, 3)), 0, 255)
        for row in range(0, 128, 8):
            cv2.line(img, (0, row), (127, row + int(rng.integers(-2, 3))), (48, 92, 138), 1)
        cv2.line(img, (20, 90), (105, 30), (30, 50, 80), 3)
    elif cls_name == "appliance_damage":
        img[:] = np.clip(np.array([175, 178, 182]) + rng.integers(-8, 8, (128, 128, 3)), 0, 255)
        for y in range(28, 98, 10):
            cv2.line(img, (18, y), (110, y), (95, 95, 100), 2)
        cv2.rectangle(img, (20, 20), (108, 108), (110, 115, 120), 2)
    return img


def train_and_evaluate(samples_per_class: int = 80) -> dict:
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(42)
    X, y = [], []
    for cls_name in DAMAGE_CLASSES:
        for _ in range(samples_per_class):
            img = _synthesize_damage_image(cls_name, rng)
            X.append(extract_cv_features(img))
            y.append(cls_name)
    X = np.array(X)
    y = np.array(y)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.25, random_state=42, stratify=y
    )

    pipeline = Pipeline([
        ("scaler", StandardScaler()),
        ("mlp", MLPClassifier(hidden_layer_sizes=(64, 32), max_iter=500, random_state=42)),
    ])
    pipeline.fit(X_train, y_train)
    preds = pipeline.predict(X_test)

    acc = float(accuracy_score(y_test, preds))
    prec = float(precision_score(y_test, preds, average="macro", zero_division=0))
    rec = float(recall_score(y_test, preds, average="macro", zero_division=0))
    f1 = float(f1_score(y_test, preds, average="macro", zero_division=0))
    cm = confusion_matrix(y_test, preds, labels=DAMAGE_CLASSES).tolist()

    # Refit on full synthetic benchmark set
    pipeline.fit(X, y)
    joblib.dump({"pipeline": pipeline, "classes": DAMAGE_CLASSES}, MODEL_PATH)

    metrics = {
        "module": "damage_classification",
        "architecture": "OpenCV Feature Extractor + Multi-Layer Perceptron (CPU-lightweight baseline)",
        "dataset_note": "Synthetic procedural damage texture dataset (400 images across 5 classes); replace with real labelled photos for production transfer learning",
        "classes": DAMAGE_CLASSES,
        "accuracy": round(acc, 4),
        "precision_macro": round(prec, 4),
        "recall_macro": round(rec, 4),
        "f1_macro": round(f1, 4),
        "confusion_matrix": cm,
    }
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


_MODEL_CACHE = None


def _get_model():
    global _MODEL_CACHE
    if _MODEL_CACHE is not None:
        return _MODEL_CACHE
    if not MODEL_PATH.exists():
        train_and_evaluate()
    _MODEL_CACHE = joblib.load(MODEL_PATH)
    return _MODEL_CACHE


def classify_damage_image_bytes(image_bytes: bytes) -> dict:
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode uploaded image")

    artifact = _get_model()
    pipeline = artifact["pipeline"]
    feats = extract_cv_features(img).reshape(1, -1)
    probs = pipeline.predict_proba(feats)[0]
    classes = list(pipeline.classes_)
    ranked = sorted(zip(classes, probs), key=lambda x: x[1], reverse=True)

    best_cls, best_prob = ranked[0]
    confidence = round(float(best_prob), 4)
    svc_name, svc_slug = DAMAGE_TO_SERVICE.get(best_cls, ("General Maintenance", "general_maintenance"))

    return {
        "predicted_damage": best_cls.replace("_", " ").title(),
        "suggested_service_category": svc_name,
        "category_slug": svc_slug,
        "confidence": confidence,
        "requires_manual_selection": confidence < 0.45,
        "probabilities": [
            {
                "damage_class": cls,
                "service_category": DAMAGE_TO_SERVICE[cls][0],
                "probability": round(float(p), 4),
            }
            for cls, p in ranked
        ],
        "disclaimer": (
            "Visual classification assists service category selection only and cannot determine "
            "the exact root cause or guarantee structural or electrical safety."
        ),
        "model_used": "opencv_mlp_damage_classifier",
    }
