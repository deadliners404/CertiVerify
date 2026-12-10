from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np

from app.core.config import BUNDLED_ML_DIR, settings
from app.ml.features import FEATURE_NAMES, dict_to_vector, sanitize_features
from app.ml.forest import CertiVerifyRandomForest, stratified_kfold_metrics

MODEL_FILENAME = "fraud_model.joblib"
META_FILENAME = "model_meta.json"
FEEDBACK_FILENAME = "feedback_dataset.jsonl"


def _feedback_path() -> Path:
    return settings.artifacts_dir() / FEEDBACK_FILENAME


def _model_path() -> Path:
    return settings.artifacts_dir() / MODEL_FILENAME


def _meta_path() -> Path:
    return settings.artifacts_dir() / META_FILENAME


def load_feedback_samples() -> list[dict[str, Any]]:
    """Load persisted reviewer feedback samples from disk (or bundled fallback)."""
    for candidate in (_feedback_path(), BUNDLED_ML_DIR / FEEDBACK_FILENAME):
        if candidate.exists():
            samples: list[dict[str, Any]] = []
            for line in candidate.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if not line:
                    continue
                try:
                    row = json.loads(line)
                    label = int(row.get("label", 0))
                    if label not in (0, 1):
                        continue
                    samples.append(
                        {
                            "features": sanitize_features(row.get("features")),
                            "label": label,
                            "source": str(row.get("source", "reviewer_decision")),
                            "created_at": str(row.get("created_at", "")),
                        }
                    )
                except Exception:
                    continue
            return samples
    return []


def append_feedback_sample(
    features: dict[str, float],
    label: int,
    source: str = "reviewer_decision",
    note: str | None = None,
) -> dict[str, Any]:
    """Persist one verified training observation for continuous model learning."""
    clean = sanitize_features(features)
    entry = {
        "features": clean,
        "label": 1 if int(label) == 1 else 0,
        "source": source,
        "note": note,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    path = _feedback_path()
    with path.open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(entry) + "\n")
    return entry


def generate_baseline_dataset(seed: int = 42) -> tuple[list[list[float]], list[int]]:
    """
    Generate a reproducible institutional baseline dataset (240 labeled profiles)
    representing genuine scans/PDFs (0) vs tampered/edited/mismatched files (1).
    """
    rng = np.random.default_rng(seed)
    X: list[list[float]] = []
    y: list[int] = []

    # 1. Genuine clean document images (85 samples)
    for _ in range(85):
        ocr_checked = float(rng.choice([0.0, 1.0], p=[0.25, 0.75]))
        feat = {
            "ela_mean": float(rng.uniform(1.8, 9.5)),
            "ela_max": float(rng.uniform(8.0, 38.0)),
            "ela_block_cv": float(rng.uniform(0.12, 0.58)),
            "noise_cv": float(rng.uniform(0.15, 1.25)),
            "edge_density": float(rng.uniform(0.03, 0.16)),
            "low_resolution": 0.0,
            "aspect_ratio": float(rng.uniform(0.68, 1.55)),
            "has_editor_software": 0.0,
            "is_pdf": 0.0,
            "pdf_revisions": 0.0,
            "ocr_checked": ocr_checked,
            "ocr_consistency": float(rng.uniform(0.75, 1.0)) if ocr_checked else 1.0,
        }
        X.append(dict_to_vector(feat))
        y.append(0)

    # 2. Genuine college/official PDFs (35 samples)
    for _ in range(35):
        ocr_checked = float(rng.choice([0.0, 1.0], p=[0.2, 0.8]))
        feat = {
            "ela_mean": 0.0,
            "ela_max": 0.0,
            "ela_block_cv": 0.0,
            "noise_cv": 0.0,
            "edge_density": 0.0,
            "low_resolution": 0.0,
            "aspect_ratio": 0.71,
            "has_editor_software": 0.0,
            "is_pdf": 1.0,
            "pdf_revisions": float(rng.choice([1.0, 2.0], p=[0.85, 0.15])),
            "ocr_checked": ocr_checked,
            "ocr_consistency": float(rng.uniform(0.8, 1.0)) if ocr_checked else 1.0,
        }
        X.append(dict_to_vector(feat))
        y.append(0)

    # 3. Tampered / spliced / re-edited images (70 samples)
    for idx in range(70):
        mode = idx % 4
        has_sw = 1.0 if mode == 1 else float(rng.choice([0.0, 1.0], p=[0.7, 0.3]))
        ocr_checked = float(rng.choice([0.0, 1.0], p=[0.3, 0.7]))
        low_res = 1.0 if mode == 3 else (1.0 if (mode == 2 and rng.random() < 0.5) else 0.0)
        ocr_cons = float(rng.uniform(0.0, 0.45)) if (ocr_checked and mode == 2) else (float(rng.uniform(0.25, 0.88)) if ocr_checked else 1.0)
        feat = {
            "ela_mean": float(rng.uniform(8.5, 26.0)) if mode != 3 else float(rng.uniform(5.0, 15.0)),
            "ela_max": float(rng.uniform(46.0, 118.0)) if mode != 3 else float(rng.uniform(28.0, 75.0)),
            "ela_block_cv": float(rng.uniform(0.68, 2.45)),
            "noise_cv": float(rng.uniform(1.45, 3.90)),
            "edge_density": float(rng.uniform(0.05, 0.28)),
            "low_resolution": low_res,
            "aspect_ratio": float(rng.uniform(0.65, 1.7)),
            "has_editor_software": has_sw,
            "is_pdf": 0.0,
            "pdf_revisions": 0.0,
            "ocr_checked": ocr_checked,
            "ocr_consistency": ocr_cons,
        }
        X.append(dict_to_vector(feat))
        y.append(1)

    # 4. Tampered / re-saved PDFs & mismatched text documents (50 samples)
    for idx in range(50):
        mode = idx % 2
        feat = {
            "ela_mean": 0.0,
            "ela_max": 0.0,
            "ela_block_cv": 0.0,
            "noise_cv": 0.0,
            "edge_density": 0.0,
            "low_resolution": 0.0,
            "aspect_ratio": 0.71,
            "has_editor_software": 1.0 if mode == 0 else float(rng.choice([0.0, 1.0], p=[0.6, 0.4])),
            "is_pdf": 1.0,
            "pdf_revisions": float(rng.integers(3, 8)) if mode == 0 else float(rng.choice([1.0, 2.0, 3.0])),
            "ocr_checked": 1.0,
            "ocr_consistency": float(rng.uniform(0.0, 0.45)) if mode == 1 else float(rng.uniform(0.15, 0.65)),
        }
        X.append(dict_to_vector(feat))
        y.append(1)

    return X, y


def train_fraud_model(
    external_feedback_samples: list[dict[str, Any]] | None = None,
    use_existing_feedback: bool = True,
) -> tuple[CertiVerifyRandomForest, dict[str, Any]]:
    """Train RandomForest ensemble on baseline + reviewer feedback samples and save artifacts."""
    base_X, base_y = generate_baseline_dataset()
    feedback = list(load_feedback_samples()) if use_existing_feedback else []

    if external_feedback_samples:
        for row in external_feedback_samples:
            label = int(row.get("label", 0))
            if label in (0, 1):
                feedback.append(
                    {
                        "features": sanitize_features(row.get("features")),
                        "label": label,
                        "source": str(row.get("source", "synced_feedback")),
                    }
                )

    fb_X = [dict_to_vector(item["features"]) for item in feedback]
    fb_y = [int(item["label"]) for item in feedback]

    X = np.array(base_X + fb_X, dtype=np.float64)
    y = np.array(base_y + fb_y, dtype=np.int64)
    sample_weights = np.array(([1.0] * len(base_y)) + ([2.5] * len(fb_y)), dtype=np.float64)

    cv_acc, cv_f1 = stratified_kfold_metrics(X, y, sample_weights, n_splits=5, seed=42)

    clf = CertiVerifyRandomForest(n_estimators=35, max_depth=6, min_samples_leaf=2, random_state=42)
    clf.fit(X, y, sample_weight=sample_weights)

    genuine_mask = y == 0
    fraud_mask = y == 1
    genuine_means = {
        name: round(float(np.mean(X[genuine_mask, i])), 4) for i, name in enumerate(FEATURE_NAMES)
    }
    fraud_means = {
        name: round(float(np.mean(X[fraud_mask, i])), 4) for i, name in enumerate(FEATURE_NAMES)
    }
    importances = {name: round(float(val), 4) for name, val in zip(FEATURE_NAMES, clf.feature_importances_)}

    meta: dict[str, Any] = {
        "status": "ready",
        "model_name": "CertiVerifyRandomForest",
        "model_version": f"2.1.{len(fb_y)}" if feedback else "2.0.0",
        "feature_count": len(FEATURE_NAMES),
        "feature_names": FEATURE_NAMES,
        "baseline_samples": len(base_y),
        "feedback_samples": len(fb_y),
        "total_samples": int(len(y)),
        "cv_accuracy": cv_acc,
        "cv_f1": cv_f1,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "genuine_means": genuine_means,
        "fraud_means": fraud_means,
        "feature_importances": importances,
        "serverless_mode": settings.IS_SERVERLESS,
    }

    joblib.dump({"model": clf, "meta": meta}, _model_path())
    _meta_path().write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return clf, meta


if __name__ == "__main__":
    _, summary = train_fraud_model()
    print(json.dumps({k: v for k, v in summary.items() if k not in ("genuine_means", "fraud_means")}, indent=2))
