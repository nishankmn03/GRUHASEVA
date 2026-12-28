"""Predictive Household Service Demand Forecasting (Seasonal Naive, RF, GBR, SARIMA)."""

from datetime import date, timedelta
import json
from pathlib import Path
import time
from typing import Optional
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Ridge
from sklearn.metrics import mean_absolute_error, root_mean_squared_error
from sqlalchemy.orm import Session
from statsmodels.tsa.statespace.sarimax import SARIMAX

from app.models.bookings import Booking
from app.models.services import Service, ServiceCategory

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"
METRICS_PATH = ARTIFACT_DIR / "metrics.json"
_FORECAST_CACHE: dict[tuple, tuple[float, dict]] = {}
_FORECAST_TTL_SECONDS = 60.0


def _build_daily_series(db: Session, category_slug: Optional[str] = None) -> pd.DataFrame:
    query = db.query(Booking.scheduled_at, ServiceCategory.slug).join(
        Service, Booking.service_id == Service.id
    ).join(ServiceCategory, Service.category_id == ServiceCategory.id)

    if category_slug:
        query = query.filter(ServiceCategory.slug == category_slug)

    rows = query.all()
    if not rows:
        # Return empty 30-day zero series if no bookings yet
        end_d = date.today()
        dates = [end_d - timedelta(days=i) for i in range(29, -1, -1)]
        return pd.DataFrame({"ds": pd.to_datetime(dates), "y": [0.0] * len(dates)})

    df = pd.DataFrame([{"ds": r[0].date(), "y": 1.0} for r in rows])
    daily = df.groupby("ds")["y"].sum().reset_index()
    daily["ds"] = pd.to_datetime(daily["ds"])
    full_idx = pd.date_range(daily["ds"].min(), max(daily["ds"].max(), pd.Timestamp(date.today())), freq="D")
    daily = daily.set_index("ds").reindex(full_idx, fill_value=0.0).rename_axis("ds").reset_index()
    return daily


def _extract_time_features(df: pd.DataFrame) -> pd.DataFrame:
    out = df.copy()
    out["dow"] = out["ds"].dt.dayofweek
    out["is_weekend"] = (out["dow"] >= 5).astype(int)
    out["day"] = out["ds"].dt.day
    out["month"] = out["ds"].dt.month
    out["lag_1"] = out["y"].shift(1).fillna(out["y"].mean())
    out["lag_7"] = out["y"].shift(7).fillna(out["y"].mean())
    out["roll_7"] = out["y"].shift(1).rolling(7, min_periods=1).mean().fillna(out["y"].mean())
    return out


def _mape(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    mask = y_true > 0
    if not np.any(mask):
        return 0.0
    return float(np.mean(np.abs((y_true[mask] - y_pred[mask]) / y_true[mask])) * 100.0)


def forecast_demand(
    db: Session, category_slug: Optional[str] = None, horizon_days: int = 14
) -> dict:
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    daily = _build_daily_series(db, category_slug)
    cache_key = (
        category_slug or "all",
        horizon_days,
        len(daily),
        float(daily["y"].sum()) if len(daily) else 0.0,
    )
    cached = _FORECAST_CACHE.get(cache_key)
    if cached and (time.monotonic() - cached[0]) < _FORECAST_TTL_SECONDS:
        return cached[1]

    if len(daily) < 14:
        avg_val = float(daily["y"].mean()) if len(daily) else 1.0
        last_date = daily["ds"].max()
        forecast_points = [
            {
                "date": (last_date + timedelta(days=i)).strftime("%Y-%m-%d"),
                "predicted_bookings": round(avg_val, 2),
            }
            for i in range(1, horizon_days + 1)
        ]
        return {
            "category": category_slug or "all",
            "horizon_days": horizon_days,
            "model_used": "mean_baseline_insufficient_history",
            "historical_points": [
                {"date": d.strftime("%Y-%m-%d"), "actual_bookings": float(y)}
                for d, y in zip(daily["ds"].tail(30), daily["y"].tail(30))
            ],
            "forecast_points": forecast_points,
            "metrics": {"note": "Need >= 14 days of booking history for ML/SARIMA evaluation"},
        }

    feat_df = _extract_time_features(daily)
    feature_cols = ["dow", "is_weekend", "day", "month", "lag_1", "lag_7", "roll_7"]

    # Chronological 80/20 split (no future leakage)
    split_idx = max(7, int(len(feat_df) * 0.8))
    train_df = feat_df.iloc[:split_idx]
    test_df = feat_df.iloc[split_idx:]

    y_test = test_df["y"].values
    models = {
        "ridge_regression": Ridge(alpha=1.0),
        "random_forest": RandomForestRegressor(n_estimators=80, max_depth=6, random_state=42),
        "gradient_boosting": GradientBoostingRegressor(n_estimators=80, max_depth=3, random_state=42),
    }

    eval_results = {}
    # Seasonal Naive baseline (7-day lag)
    naive_preds = test_df["lag_7"].values
    eval_results["seasonal_naive_baseline"] = {
        "mae": round(float(mean_absolute_error(y_test, naive_preds)), 4),
        "rmse": round(float(root_mean_squared_error(y_test, naive_preds)), 4),
        "mape": round(_mape(y_test, naive_preds), 2),
    }

    best_name = "seasonal_naive_baseline"
    best_rmse = eval_results["seasonal_naive_baseline"]["rmse"]
    best_model = None

    for name, mdl in models.items():
        mdl.fit(train_df[feature_cols], train_df["y"])
        preds = np.clip(mdl.predict(test_df[feature_cols]), 0.0, None)
        mae = float(mean_absolute_error(y_test, preds))
        rmse = float(root_mean_squared_error(y_test, preds))
        eval_results[name] = {
            "mae": round(mae, 4),
            "rmse": round(rmse, 4),
            "mape": round(_mape(y_test, preds), 2),
        }
        if rmse < best_rmse:
            best_rmse = rmse
            best_name = name
            best_model = mdl

    # SARIMA evaluation when history >= 28 days
    sarima_fit = None
    if len(train_df) >= 21 and len(test_df) >= 1:
        try:
            sarima = SARIMAX(
                train_df["y"].values,
                order=(1, 0, 1),
                seasonal_order=(1, 0, 0, 7),
                enforce_stationarity=False,
                enforce_invertibility=False,
            )
            sarima_res = sarima.fit(disp=False)
            spreds = np.clip(sarima_res.forecast(steps=len(test_df)), 0.0, None)
            s_rmse = float(root_mean_squared_error(y_test, spreds))
            eval_results["sarima"] = {
                "mae": round(float(mean_absolute_error(y_test, spreds)), 4),
                "rmse": round(s_rmse, 4),
                "mape": round(_mape(y_test, spreds), 2),
            }
            if s_rmse < best_rmse:
                best_rmse = s_rmse
                best_name = "sarima"
                sarima_fit = SARIMAX(
                    feat_df["y"].values,
                    order=(1, 0, 1),
                    seasonal_order=(1, 0, 0, 7),
                    enforce_stationarity=False,
                    enforce_invertibility=False,
                ).fit(disp=False)
        except Exception:
            pass

    # Produce recursive future forecast
    last_date = feat_df["ds"].max()
    forecast_points = []
    if best_name == "sarima" and sarima_fit is not None:
        future_vals = np.clip(sarima_fit.forecast(steps=horizon_days), 0.0, None)
        for i, val in enumerate(future_vals, start=1):
            forecast_points.append(
                {
                    "date": (last_date + timedelta(days=i)).strftime("%Y-%m-%d"),
                    "predicted_bookings": round(float(val), 2),
                }
            )
    else:
        if best_model is None:
            best_model = models["random_forest"]
        best_model.fit(feat_df[feature_cols], feat_df["y"])
        history_y = list(feat_df["y"].values)
        for i in range(1, horizon_days + 1):
            fut_dt = last_date + timedelta(days=i)
            lag_1 = history_y[-1]
            lag_7 = history_y[-7] if len(history_y) >= 7 else float(np.mean(history_y))
            roll_7 = float(np.mean(history_y[-7:]))
            X_fut = pd.DataFrame(
                [
                    {
                        "dow": fut_dt.dayofweek,
                        "is_weekend": int(fut_dt.dayofweek >= 5),
                        "day": fut_dt.day,
                        "month": fut_dt.month,
                        "lag_1": lag_1,
                        "lag_7": lag_7,
                        "roll_7": roll_7,
                    }
                ]
            )
            pred_val = max(0.0, float(best_model.predict(X_fut)[0]))
            history_y.append(pred_val)
            forecast_points.append(
                {
                    "date": fut_dt.strftime("%Y-%m-%d"),
                    "predicted_bookings": round(pred_val, 2),
                }
            )

    metrics_payload = {
        "module": "demand_forecasting",
        "category": category_slug or "all",
        "selected_model": best_name,
        "train_days": len(train_df),
        "test_days": len(test_df),
        "model_comparison": eval_results,
    }
    METRICS_PATH.write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")

    result = {
        "category": category_slug or "all",
        "horizon_days": horizon_days,
        "model_used": best_name,
        "historical_points": [
            {"date": d.strftime("%Y-%m-%d"), "actual_bookings": float(y)}
            for d, y in zip(daily["ds"].tail(30), daily["y"].tail(30))
        ],
        "forecast_points": forecast_points,
        "metrics": metrics_payload,
    }
    _FORECAST_CACHE[cache_key] = (time.monotonic(), result)
    return result
