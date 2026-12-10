import shutil
import threading
from typing import Any

import joblib
import numpy as np

from app.core.config import BUNDLED_ML_DIR, settings
from app.ml.features import FEATURE_LABELS, FEATURE_NAMES, dict_to_vector, sanitize_features
from app.ml.trainer import META_FILENAME, MODEL_FILENAME, append_feedback_sample, train_fraud_model
from app.models.schemas import MLFactor, MLPrediction

_LOCK = threading.Lock()
_BUNDLE: dict[str, Any] | None = None


def _ensure_loaded() -> dict[str, Any]:
    global _BUNDLE
    if _BUNDLE is not None:
        return _BUNDLE

    with _LOCK:
        if _BUNDLE is not None:
            return _BUNDLE

        active_dir = settings.artifacts_dir()
        model_file = active_dir / MODEL_FILENAME
        meta_file = active_dir / META_FILENAME

        # On read-only serverless hosts, seed /tmp from the bundled pre-trained model if present.
        if not model_file.exists() and (BUNDLED_ML_DIR / MODEL_FILENAME).exists():
            shutil.copy2(BUNDLED_ML_DIR / MODEL_FILENAME, model_file)
            if (BUNDLED_ML_DIR / META_FILENAME).exists():
                shutil.copy2(BUNDLED_ML_DIR / META_FILENAME, meta_file)

        if model_file.exists():
            try:
                loaded = joblib.load(model_file)
                if isinstance(loaded, dict) and "model" in loaded and "meta" in loaded:
                    _BUNDLE = loaded
                    return _BUNDLE
            except Exception:
                pass

        clf, meta = train_fraud_model()
        _BUNDLE = {"model": clf, "meta": meta}
        return _BUNDLE


def record_feedback_and_retrain(
    *,
    features: dict[str, float],
    label: int,
    source: str = "reviewer_decision",
    note: str | None = None,
    retrain: bool = True,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Atomically append a verified feedback sample and optionally retrain under _LOCK."""
    global _BUNDLE
    with _LOCK:
        entry = append_feedback_sample(features=features, label=label, source=source, note=note)
        if retrain:
            clf, meta = train_fraud_model(use_existing_feedback=True)
            _BUNDLE = {"model": clf, "meta": meta}
        else:
            bundle = _ensure_loaded_locked()
            meta = dict(bundle["meta"])
        return entry, meta


def _ensure_loaded_locked() -> dict[str, Any]:
    global _BUNDLE
    if _BUNDLE is not None:
        return _BUNDLE
    active_dir = settings.artifacts_dir()
    model_file = active_dir / MODEL_FILENAME
    meta_file = active_dir / META_FILENAME
    if not model_file.exists() and (BUNDLED_ML_DIR / MODEL_FILENAME).exists():
        shutil.copy2(BUNDLED_ML_DIR / MODEL_FILENAME, model_file)
        if (BUNDLED_ML_DIR / META_FILENAME).exists():
            shutil.copy2(BUNDLED_ML_DIR / META_FILENAME, meta_file)
    if model_file.exists():
        try:
            loaded = joblib.load(model_file)
            if isinstance(loaded, dict) and "model" in loaded and "meta" in loaded:
                _BUNDLE = loaded
                return _BUNDLE
        except Exception:
            pass
    clf, meta = train_fraud_model()
    _BUNDLE = {"model": clf, "meta": meta}
    return _BUNDLE


def reload_after_training(
    external_feedback_samples: list[dict[str, Any]] | None = None,
    use_existing_feedback: bool = True,
) -> dict[str, Any]:
    """Retrain the ML forest and hot-swap the active in-memory bundle."""
    global _BUNDLE
    with _LOCK:
        clf, meta = train_fraud_model(
            external_feedback_samples=external_feedback_samples,
            use_existing_feedback=use_existing_feedback,
        )
        _BUNDLE = {"model": clf, "meta": meta}
        return meta


def get_model_status() -> dict[str, Any]:
    bundle = _ensure_loaded()
    meta = dict(bundle["meta"])
    meta["serverless_mode"] = settings.IS_SERVERLESS
    return meta


def predict_fraud(raw_features: dict[str, float]) -> MLPrediction:
    """Predict fraud probability and return top model-weighted forensic factors."""
    bundle = _ensure_loaded()
    clf = bundle["model"]
    meta = bundle["meta"]

    clean = sanitize_features(raw_features)
    vector = np.array([dict_to_vector(clean)], dtype=np.float64)
    proba = float(clf.predict_proba(vector)[0][1])
    ml_risk_score = round(min(max(proba * 100.0, 0.0), 100.0), 1)
    predicted_label = 1 if proba >= 0.5 else 0

    importances = meta.get("feature_importances", {})
    genuine_means = meta.get("genuine_means", {})
    fraud_means = meta.get("fraud_means", {})

    factors: list[MLFactor] = []
    for name in FEATURE_NAMES:
        imp = float(importances.get(name, 0.0))
        if imp <= 0.02:
            continue
        val = clean[name]
        g_mean = float(genuine_means.get(name, val))
        f_mean = float(fraud_means.get(name, val))
        dist_fraud = abs(val - f_mean)
        dist_genuine = abs(val - g_mean)
        if abs(f_mean - g_mean) < 1e-4:
            impact = "neutral"
        elif dist_fraud < dist_genuine:
            impact = "risk"
        else:
            impact = "safe"

        factors.append(
            MLFactor(
                feature=name,
                label=FEATURE_LABELS.get(name, name),
                value=round(val, 3),
                importance=round(imp, 3),
                impact=impact,
            )
        )

    factors.sort(key=lambda f: f.importance, reverse=True)

    return MLPrediction(
        model_used=True,
        model_name=str(meta.get("model_name", "CertiVerifyRandomForest")),
        model_version=str(meta.get("model_version", "2.0.0")),
        feedback_samples=int(meta.get("feedback_samples", 0)),
        fraud_probability=round(proba, 4),
        ml_risk_score=ml_risk_score,
        predicted_label=predicted_label,
        top_factors=factors[:4],
        features=clean,
    )
