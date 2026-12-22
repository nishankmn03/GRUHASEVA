"""Train, evaluate, and persist the NLP Household Complaint Classifier."""

import json
from pathlib import Path
import re
import joblib
import numpy as np
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score, train_test_split
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC

from ai_services.complaint_classifier.dataset import COMPLAINT_SAMPLES

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
MODEL_PATH = ARTIFACT_DIR / "complaint_classifier.joblib"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"


def normalize_text(text: str) -> str:
    text = text.lower().strip()
    text = re.sub(r"[^a-z0-9\s\-]", " ", text)
    text = re.sub(r"\s+", " ", text)
    return text


def train_and_evaluate() -> dict:
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    texts = [normalize_text(t) for t, _ in COMPLAINT_SAMPLES]
    labels = [lbl for _, lbl in COMPLAINT_SAMPLES]

    X_train, X_test, y_train, y_test = train_test_split(
        texts, labels, test_size=0.25, random_state=42, stratify=labels
    )

    candidates = {
        "naive_bayes_baseline": Pipeline(
            [
                ("tfidf", TfidfVectorizer(ngram_range=(1, 2), stop_words="english")),
                ("clf", MultinomialNB(alpha=0.5)),
            ]
        ),
        "logistic_regression": Pipeline(
            [
                ("tfidf", TfidfVectorizer(ngram_range=(1, 2), stop_words="english")),
                ("clf", LogisticRegression(C=3.0, max_iter=1000, random_state=42)),
            ]
        ),
        "linear_svm_calibrated": Pipeline(
            [
                ("tfidf", TfidfVectorizer(ngram_range=(1, 2), stop_words="english")),
                ("clf", CalibratedClassifierCV(LinearSVC(C=1.5, random_state=42), cv=3)),
            ]
        ),
    }

    cv = StratifiedKFold(n_splits=5, shuffle=True, random_state=42)
    comparison = {}
    best_name = None
    best_f1 = -1.0
    best_pipeline = None

    for name, pipe in candidates.items():
        cv_scores = cross_val_score(pipe, X_train, y_train, cv=cv, scoring="f1_macro")
        pipe.fit(X_train, y_train)
        preds = pipe.predict(X_test)
        acc = float(accuracy_score(y_test, preds))
        prec = float(precision_score(y_test, preds, average="macro", zero_division=0))
        rec = float(recall_score(y_test, preds, average="macro", zero_division=0))
        macro_f1 = float(f1_score(y_test, preds, average="macro", zero_division=0))
        micro_f1 = float(f1_score(y_test, preds, average="micro", zero_division=0))

        comparison[name] = {
            "cv_macro_f1_mean": round(float(np.mean(cv_scores)), 4),
            "cv_macro_f1_std": round(float(np.std(cv_scores)), 4),
            "test_accuracy": round(acc, 4),
            "test_precision_macro": round(prec, 4),
            "test_recall_macro": round(rec, 4),
            "test_macro_f1": round(macro_f1, 4),
            "test_micro_f1": round(micro_f1, 4),
        }
        if macro_f1 > best_f1:
            best_f1 = macro_f1
            best_name = name
            best_pipeline = pipe

    best_preds = best_pipeline.predict(X_test)
    classes = sorted(list(set(labels)))
    cm = confusion_matrix(y_test, best_preds, labels=classes).tolist()
    report = classification_report(y_test, best_preds, output_dict=True, zero_division=0)

    # Refit winning pipeline on full labelled dataset for production serving while preserving evaluation metrics
    final_pipeline = candidates[best_name]
    final_pipeline.fit(texts, labels)
    joblib.dump({"pipeline": final_pipeline, "model_name": best_name, "classes": classes}, MODEL_PATH)

    metrics = {
        "module": "complaint_classifier",
        "dataset_size": len(COMPLAINT_SAMPLES),
        "train_size": len(X_train),
        "test_size": len(X_test),
        "selected_model": best_name,
        "classes": classes,
        "model_comparison": comparison,
        "confusion_matrix": cm,
        "classification_report": report,
    }
    METRICS_PATH.write_text(json.dumps(metrics, indent=2), encoding="utf-8")
    return metrics


if __name__ == "__main__":
    result = train_and_evaluate()
    print("Complaint Classifier Trained:", result["selected_model"])
    print("Comparison:", json.dumps(result["model_comparison"], indent=2))
