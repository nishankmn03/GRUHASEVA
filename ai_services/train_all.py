"""Train and evaluate all GRUHASEVA offline AI/ML models and save evaluation reports."""

import json
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from ai_services.complaint_classifier.train import train_and_evaluate as train_complaint
from ai_services.provider_recommendation.service import train_and_evaluate as train_recommender
from ai_services.damage_classification.service import train_and_evaluate as train_damage
from ai_services.intelligent_scheduling.service import evaluate_scheduler_benchmark
from ai_services.anomaly_detection.service import train_and_evaluate as train_anomaly
from ai_services.predictive_maintenance.service import train_and_evaluate as train_maintenance


def run_all() -> dict:
    summary = {
        "complaint_classifier": train_complaint(),
        "provider_recommendation": train_recommender(),
        "damage_classification": train_damage(),
        "intelligent_scheduling": evaluate_scheduler_benchmark(),
        "anomaly_detection": train_anomaly(),
        "predictive_maintenance": train_maintenance(),
    }
    report_path = ROOT_DIR / "ai_services" / "evaluation_summary.json"
    report_path.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


if __name__ == "__main__":
    res = run_all()
    print("All AI/ML models trained and evaluated successfully.")
    for name, metrics in res.items():
        print(f" - {name}: keys={list(metrics.keys())}")
