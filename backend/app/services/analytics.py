from collections import defaultdict
from datetime import datetime, timezone
from statistics import median

import numpy as np

try:
    import pandas as pd
except Exception:
    pd = None

try:
    from sklearn.ensemble import IsolationForest
except Exception:  # optional in lightweight development environments
    IsolationForest = None

try:
    from scipy.stats import median_abs_deviation
except Exception:
    median_abs_deviation = None


DISPLAY = {
    "heart_rate": ("Heart rate", "bpm"),
    "systolic_bp": ("Systolic blood pressure", "mmHg"),
    "diastolic_bp": ("Diastolic blood pressure", "mmHg"),
    "spo2": ("Oxygen saturation", "%"),
    "temperature": ("Temperature", "°C"),
}


def _baseline(values: list[float]) -> tuple[float, float, float]:
    arr = np.asarray(values, dtype=float)
    center = float(np.median(arr))
    if median_abs_deviation is not None:
        mad = float(median_abs_deviation(arr, scale="normal"))
    else:
        mad = float(np.median(np.abs(arr - center)) * 1.4826)
    spread = mad if mad > 0.01 else float(np.std(arr))
    if spread <= 0.01:
        spread = 1.0
    return center, center - 1.5 * spread, center + 1.5 * spread


def analyze_readings(readings) -> dict:
    ordered = sorted(readings, key=lambda item: item.recorded_at)
    groups: dict[str, list] = defaultdict(list)
    for reading in ordered:
        groups[reading.metric].append(reading)

    summaries = []
    alerts = []
    for metric, items in groups.items():
        vals = [float(item.value) for item in items]
        # Avoid training on the newest few points so flagged values do not inflate the baseline.
        baseline_source = vals[:-3] if len(vals) >= 8 else vals
        center, lower, upper = _baseline(baseline_source)
        anomaly_indexes: set[int] = set()
        if IsolationForest is not None and len(vals) >= 20:
            try:
                model = IsolationForest(contamination="auto", random_state=42, n_estimators=100)
                labels = model.fit_predict(np.asarray(vals).reshape(-1, 1))
                anomaly_indexes = {i for i, label in enumerate(labels) if label < 0}
            except Exception:
                anomaly_indexes = set()

        title, unit = DISPLAY.get(metric, (metric.replace("_", " ").title(), items[-1].unit))
        if pd is not None:
            rolling_average = float(pd.Series(vals, dtype="float64").rolling(window=7, min_periods=1).mean().iloc[-1])
        else:
            rolling_average = float(np.mean(vals[-7:] or vals))
        summary = {
            "metric": metric,
            "label": title,
            "unit": unit,
            "latest": vals[-1],
            "latest_at": items[-1].recorded_at.isoformat(),
            "rolling_average": round(rolling_average, 2),
            "personal_baseline": {"median": round(center, 2), "lower": round(lower, 2), "upper": round(upper, 2)},
            "is_simulated": all(bool(item.is_simulated) for item in items),
        }
        summaries.append(summary)

        for idx, item in enumerate(items):
            deviation = abs(float(item.value) - center)
            robust_outlier = deviation > max(3.5 * (upper - center) / 1.5, 4.0)
            model_candidate = idx in anomaly_indexes and deviation > max(2.5 * (upper - center) / 1.5, 3.0)
            if robust_outlier or model_candidate:
                alerts.append({
                    "id": f"{metric}-{item.id}",
                    "reading_id": item.id,
                    "metric": metric,
                    "label": title,
                    "value": float(item.value),
                    "unit": unit,
                    "recorded_at": item.recorded_at.isoformat(),
                    "explanation": f"This value differs from the patient's recent individual baseline (median {center:.1f} {unit}). A statistical outlier candidate is a prompt for review, not a diagnosis.",
                    "method": "robust rolling baseline + Isolation Forest candidate" if model_candidate else "robust rolling baseline",
                    "is_simulated": bool(item.is_simulated),
                    "review_status": "needs_review",
                })

    alerts.sort(key=lambda item: item["recorded_at"], reverse=True)
    return {"metrics": summaries, "alerts": alerts, "generated_at": datetime.now(timezone.utc).isoformat(), "disclaimer": "Statistical prompts do not diagnose disease; clinician review is required."}
