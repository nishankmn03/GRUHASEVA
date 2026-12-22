# GRUHASEVA (ಗೃಹಸೇವೆ): Academic Project Report

## 1. Abstract
GRUHASEVA is an integrated full-stack web application and intelligent decision-support platform designed to modernize household repair and preventive maintenance management. Built with React.js, FastAPI, SQLAlchemy, and PostgreSQL/SQLite, the platform supports three distinct roles—Customer, Service Provider, and Administrator—and extends a traditional home-service marketplace with eight practical Machine Learning and Computer Vision modules: NLP complaint classification, ML provider ranking, chronological demand forecasting, image-based damage categorization, a grounded conversational assistant, conflict-aware scheduling optimization, behavioral anomaly detection, and predictive appliance maintenance.

## 2. Introduction & Background
Urban households rely on fragmented channels—phone directories, informal referrals, and messaging apps—to locate plumbers, electricians, carpenters, and appliance technicians. This causes appointment conflicts, opaque pricing, lack of verification, and reactive equipment repairs after failures occur.

## 3. Problem Statement & Objectives
- **Problem:** Customers lack structured service discovery, objective provider comparison, transparent booking tracking, and preventive appliance care; providers struggle with schedule conflicts; administrators lack automated demand and risk visibility.
- **Objectives:** Deliver a role-segregated, JWT-secured platform integrating 27 normalized database tables, real-time WebSocket updates, and measurably evaluated AI/ML services.

## 4. Existing System vs. Proposed Contributions (Research Context)
| Dimension | Baseline Home-Service Marketplace (Existing System) | Proposed GRUHASEVA Contributions |
|---|---|---|
| Discovery & Intake | Manual category browsing | NLP complaint classification + CV damage image suggestion |
| Provider Selection | Basic list / static rating sort | Gradient-Boosted ranking with distance, rating, availability & completion factors |
| Scheduling | Manual phone confirmation | SciPy linear assignment conflict-free scheduling + provider confirmation |
| Support | Static FAQ page | Grounded TF-IDF + live database chatbot |
| Operations & Risk | Manual log checks | SARIMA/RF/GBR demand forecasting + Isolation Forest advisory anomaly alerts |
| Maintenance | Reactive breakdown repair | Random Forest + interval predictive maintenance reminders |

## 5. System Requirements & Architecture
- **Software:** Python 3.12, FastAPI 0.115, SQLAlchemy 2.0, Scikit-learn 1.6, SciPy 1.14, Statsmodels 0.14, OpenCV 4.10, React 18, Tailwind CSS 4, PostgreSQL 16 / SQLite 3, Docker.
- **Hardware (Minimum):** Dual-core CPU, 4 GB RAM, 2 GB disk space (runs on standard CPU without GPU dependency).
- Detailed diagrams and schema are provided in [SYSTEM_ARCHITECTURE.md](../architecture/SYSTEM_ARCHITECTURE.md) and [ER_AND_UML_DIAGRAMS.md](../diagrams/ER_AND_UML_DIAGRAMS.md).

## 6. AI/ML Methodology & Observed Experimental Results
All metrics below were measured directly by executing `ai_services/train_all.py` on the project datasets (`ai_services/evaluation_summary.json`). Synthetic/curated datasets are explicitly noted.

### 6.1 NLP Complaint Classification (160 curated samples, 120 train / 40 test, 8 classes)
- `naive_bayes_baseline` (selected): **Accuracy = 0.6500**, Precision (macro) = 0.6875, Recall (macro) = 0.6500, **Macro F1 = 0.6543**, Micro F1 = 0.6500 (5-fold CV Macro F1 = 0.4612 ± 0.0719).
- `logistic_regression`: Accuracy = 0.6500, Macro F1 = 0.6470 (CV Macro F1 = 0.4811 ± 0.0811).
- `linear_svm_calibrated`: Accuracy = 0.6250, Macro F1 = 0.6108.
- *Safeguard:* Predictions below confidence `0.40` prompt manual customer category confirmation.

### 6.2 Provider Recommendation (120 synthetic queries × 8 candidates)
- `baseline_weighted_rules`: Precision@3 = 0.8778, Recall@3 = 0.6533, MAP@3 = 0.8426, NDCG@3 = 0.9291.
- `gradient_boosted_ranker`: **Precision@3 = 0.9889**, Recall@3 = 0.7367, MAP@3 = 0.9889, **NDCG@3 = 0.9913**.

### 6.3 Computer Vision Damage Classification (400 synthetic procedural images, 5 classes)
- Architecture: OpenCV feature extractor (color/HSV histograms, Canny/Sobel edges, Laplacian variance) + Multi-Layer Perceptron (`MLPClassifier`).
- On the synthetic procedural benchmark: Accuracy = 1.0000, Macro F1 = 1.0000.
- *Limitation:* Procedural textures separate cleanly; real-world smartphone photos require a labelled photographic dataset and CNN/MobileNetV2 fine-tuning. The API returns a mandatory non-structural-safety disclaimer.

### 6.4 Intelligent Scheduling (12-job × 12-provider simulation)
- Greedy baseline mean cost: `4.1011`; SciPy `linear_sum_assignment`: `3.2707` (**20.25% cost reduction**, `0` scheduling conflicts).

### 6.5 Fraud & Anomaly Detection (320 normal / 45 anomalous synthetic records)
- `isolation_forest`: Recall = 1.0000, Precision = 0.3667, F1 = 0.5366, FPR = 0.2346.
- `local_outlier_factor`: Recall = 1.0000, Precision = 0.5500, F1 = 0.7097, FPR = 0.1111.
- *Policy:* Because unsupervised anomaly detectors trade precision for high recall, outputs are strictly advisory for human administrators.

### 6.6 Predictive Home Maintenance (500 synthetic appliance records)
- `random_forest` (selected): Precision = 0.9286, Recall = 0.9512, **F1 = 0.9398**.
- `gradient_boosting`: Precision = 0.9059, Recall = 0.9390, F1 = 0.9222.

## 7. Limitations & Future Enhancements
1. **Datasets:** Several AI modules use curated or synthetic datasets during academic prototyping; production deployment requires continuous collection of verified real-world labels and photographic damage datasets for MobileNetV2/EfficientNet transfer learning.
2. **External Credentials:** Payment settlement, SMS/email gateways, and commercial map APIs operate via local/sandboxed workflows unless third-party API keys are configured in `.env`.
3. **Frontend Build Environment:** Node.js 20+ is required locally (or via the provided `frontend.Dockerfile`) to bundle and serve the React application.

## 8. Conclusion & References
GRUHASEVA demonstrates a cohesive, testable integration of modern full-stack software engineering and practical machine learning for residential service management.

### References
1. Pedregosa et al., *Scikit-learn: Machine Learning in Python*, JMLR 12, pp. 2825–2830, 2011.
2. Seabold & Perktold, *Statsmodels: Econometric and Statistical Modeling with Python*, SciPy Conf., 2010.
3. Liu, Ting, & Zhou, *Isolation Forest*, IEEE ICDM, 2008.
4. FastAPI & SQLAlchemy Official Documentation.
