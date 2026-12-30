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
MODEL_VERSION = 2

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


class NonDamageImageError(ValueError):
    """Raised when an uploaded image appears to be a person/portrait rather than household damage."""


_FACE_CASCADES = None


def _get_face_cascades() -> list[cv2.CascadeClassifier]:
    global _FACE_CASCADES
    if _FACE_CASCADES is None:
        base = Path(cv2.data.haarcascades)
        cascades = []
        for fname in (
            "haarcascade_frontalface_default.xml",
            "haarcascade_frontalface_alt2.xml",
            "haarcascade_profileface.xml",
        ):
            fpath = base / fname
            if fpath.exists():
                clf = cv2.CascadeClassifier(str(fpath))
                if not clf.empty():
                    cascades.append(clf)
        _FACE_CASCADES = cascades
    return _FACE_CASCADES


def _skin_ratio_in_box(img_bgr: np.ndarray, x: int, y: int, w: int, h: int) -> float:
    roi = img_bgr[max(0, y) : y + h, max(0, x) : x + w]
    if roi.size == 0:
        return 0.0
    ycrcb = cv2.cvtColor(roi, cv2.COLOR_BGR2YCrCb)
    mask = (
        (ycrcb[:, :, 1] >= 133)
        & (ycrcb[:, :, 1] <= 175)
        & (ycrcb[:, :, 2] >= 77)
        & (ycrcb[:, :, 2] <= 129)
    )
    return float(np.mean(mask))


def _contains_human_face(img_bgr: np.ndarray) -> bool:
    """Detect prominent human faces/portraits so selfies are not misclassified as home damage."""
    h, w = img_bgr.shape[:2]
    scale = min(1.0, 480.0 / max(h, w, 1))
    resized = (
        cv2.resize(img_bgr, (max(64, int(w * scale)), max(64, int(h * scale))))
        if scale < 1.0
        else img_bgr
    )
    rh, rw = resized.shape[:2]
    min_dim = min(rh, rw)
    min_face = max(32, int(min_dim * 0.12))

    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
    eq = cv2.equalizeHist(gray)

    for clf in _get_face_cascades():
        faces = clf.detectMultiScale(
            eq,
            scaleFactor=1.1,
            minNeighbors=5,
            minSize=(min_face, min_face),
        )
        for fx, fy, fw, fh in faces:
            if _skin_ratio_in_box(resized, int(fx), int(fy), int(fw), int(fh)) >= 0.22:
                return True
    return False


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
    """Synthesize diverse procedural damage textures for reproducible baseline training."""
    img = np.full((128, 128, 3), 215, dtype=np.uint8)

    if cls_name == "wall_cracks":
        base_tone = rng.choice([[222, 224, 228], [210, 222, 232], [198, 204, 210], [235, 232, 225]])
        img[:] = np.clip(base_tone + rng.integers(-14, 14, (128, 128, 3)), 0, 255)
        for _ in range(int(rng.integers(1, 4))):
            x, y = int(rng.integers(10, 95)), int(rng.integers(5, 70))
            thickness = int(rng.integers(1, 3))
            for _ in range(int(rng.integers(10, 18))):
                nx = int(np.clip(x + rng.integers(-8, 14), 0, 127))
                ny = int(np.clip(y + rng.integers(2, 12), 0, 127))
                cv2.line(img, (x, y), (nx, ny), (40, 42, 46), thickness)
                x, y = nx, ny
    elif cls_name == "water_leakage":
        bg = rng.choice([[215, 205, 192], [220, 225, 228], [195, 208, 212]])
        img[:] = np.clip(bg + rng.integers(-12, 12, (128, 128, 3)), 0, 255)
        cx, cy = int(rng.integers(32, 96)), int(rng.integers(32, 96))
        if rng.random() < 0.5:
            cv2.circle(img, (cx, cy), int(rng.integers(22, 45)), (178, 148, 108), -1)
            cv2.circle(img, (cx, cy), int(rng.integers(12, 24)), (148, 118, 82), -1)
        else:
            # Wet bluish/cyan leak & damp patch
            cv2.rectangle(img, (cx - 10, 0), (cx + 10, 127), (185, 140, 95), -1)
            cv2.circle(img, (cx, cy + 12), int(rng.integers(20, 38)), (195, 155, 105), -1)
        img = cv2.GaussianBlur(img, (11, 11), 0)
    elif cls_name == "electrical_damage":
        img[:] = np.clip(np.array([196, 198, 204]) + rng.integers(-14, 14, (128, 128, 3)), 0, 255)
        px, py = int(rng.integers(24, 52)), int(rng.integers(24, 52))
        cv2.rectangle(img, (px, py), (px + 54, py + 54), (218, 218, 218), -1)
        cv2.circle(img, (px + 27, py + 27), int(rng.integers(16, 28)), (22, 20, 25), -1)
        cv2.line(img, (px + 12, py + 32), (px + 50, py + 10), (35, 35, 165), 2)
        cv2.line(img, (px + 18, py + 45), (px + 48, py + 40), (30, 145, 185), 2)
    elif cls_name == "furniture_damage":
        wood = rng.choice([[58, 104, 154], [42, 78, 122], [82, 134, 182], [32, 54, 88]])
        img[:] = np.clip(wood + rng.integers(-14, 14, (128, 128, 3)), 0, 255)
        vertical = rng.random() < 0.45
        for pos in range(0, 128, int(rng.integers(6, 11))):
            dark_grain = tuple(int(max(10, c - 24)) for c in wood)
            if vertical:
                cv2.line(img, (pos, 0), (pos + int(rng.integers(-2, 3)), 127), dark_grain, 1)
            else:
                cv2.line(img, (0, pos), (127, pos + int(rng.integers(-2, 3))), dark_grain, 1)
        cv2.line(img, (18, int(rng.integers(20, 100))), (110, int(rng.integers(20, 100))), (24, 42, 68), 3)
    elif cls_name == "appliance_damage":
        body = rng.choice([[178, 182, 186], [225, 228, 230], [72, 75, 80]])
        img[:] = np.clip(body + rng.integers(-10, 10, (128, 128, 3)), 0, 255)
        for y in range(24, 102, 10):
            cv2.line(img, (16, y), (112, y), (95, 98, 104), 2)
        cv2.rectangle(img, (18, 18), (110, 110), (115, 120, 125), 2)
        if rng.random() < 0.5:
            cv2.circle(img, (64, 64), 24, (110, 112, 118), 2)
    return img


def train_and_evaluate(samples_per_class: int = 160) -> dict:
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
        ("mlp", MLPClassifier(hidden_layer_sizes=(96, 48), max_iter=600, random_state=42)),
    ])
    pipeline.fit(X_train, y_train)
    preds = pipeline.predict(X_test)

    acc = float(accuracy_score(y_test, preds))
    prec = float(precision_score(y_test, preds, average="macro", zero_division=0))
    rec = float(recall_score(y_test, preds, average="macro", zero_division=0))
    f1 = float(f1_score(y_test, preds, average="macro", zero_division=0))
    cm = confusion_matrix(y_test, preds, labels=DAMAGE_CLASSES).tolist()

    # Refit on full synthetic benchmark set and compute scaled class centroids for OOD scoring
    pipeline.fit(X, y)
    scaler = pipeline.named_steps["scaler"]
    X_scaled = scaler.transform(X)
    centroids = {
        cls_name: X_scaled[y == cls_name].mean(axis=0)
        for cls_name in DAMAGE_CLASSES
    }
    joblib.dump(
        {"version": MODEL_VERSION, "pipeline": pipeline, "classes": DAMAGE_CLASSES, "centroids": centroids},
        MODEL_PATH,
    )

    metrics = {
        "module": "damage_classification",
        "architecture": "OpenCV Feature Extractor + Portrait Guard + Multi-Layer Perceptron",
        "dataset_note": "Synthetic procedural damage texture dataset (800 images across 5 classes); replace with real labelled photos for production transfer learning",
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
    if MODEL_PATH.exists():
        loaded = joblib.load(MODEL_PATH)
        if loaded.get("version") == MODEL_VERSION and "centroids" in loaded:
            _MODEL_CACHE = loaded
            return _MODEL_CACHE
    train_and_evaluate()
    _MODEL_CACHE = joblib.load(MODEL_PATH)
    return _MODEL_CACHE


def classify_damage_image_bytes(image_bytes: bytes) -> dict:
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode uploaded image")

    if _contains_human_face(img):
        raise NonDamageImageError(
            "This photo appears to contain a person or portrait rather than household damage. "
            "Please upload a clear photo of wall cracks, water leakage, electrical, furniture, or appliance damage."
        )

    artifact = _get_model()
    pipeline = artifact["pipeline"]
    centroids = artifact.get("centroids", {})
    feats = extract_cv_features(img).reshape(1, -1)
    probs = pipeline.predict_proba(feats)[0]
    classes = list(pipeline.classes_)
    ranked = sorted(zip(classes, probs), key=lambda x: x[1], reverse=True)

    best_cls, best_prob = ranked[0]
    second_prob = ranked[1][1] if len(ranked) > 1 else 0.0
    margin = float(best_prob - second_prob)

    scaled = pipeline.named_steps["scaler"].transform(feats)[0]
    min_dist = min(
        (float(np.linalg.norm(scaled - c)) for c in centroids.values()),
        default=0.0,
    )
    confidence = round(float(best_prob), 4)
    is_uncertain = confidence < 0.55 or margin < 0.15 or min_dist > 7.5
    svc_name, svc_slug = DAMAGE_TO_SERVICE.get(best_cls, ("General Maintenance", "general_maintenance"))

    warning = None
    if is_uncertain:
        warning = (
            "Low visual match for standard damage textures — please verify the photo "
            "and confirm or select the service category manually."
        )

    return {
        "predicted_damage": best_cls.replace("_", " ").title(),
        "suggested_service_category": svc_name,
        "category_slug": svc_slug,
        "confidence": confidence,
        "requires_manual_selection": is_uncertain,
        "is_valid_damage_image": not is_uncertain,
        "warning": warning,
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
