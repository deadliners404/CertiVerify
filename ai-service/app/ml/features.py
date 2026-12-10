from typing import Mapping

FEATURE_NAMES: list[str] = [
    "ela_mean",
    "ela_max",
    "ela_block_cv",
    "noise_cv",
    "edge_density",
    "low_resolution",
    "aspect_ratio",
    "has_editor_software",
    "is_pdf",
    "pdf_revisions",
    "ocr_checked",
    "ocr_consistency",
]

FEATURE_LABELS: dict[str, str] = {
    "ela_mean": "Global JPEG compression difference (ELA mean)",
    "ela_max": "Localized JPEG recompression spike (ELA max)",
    "ela_block_cv": "Regional 4x4 ELA variance (CV)",
    "noise_cv": "Spatial Laplacian noise inconsistency (CV)",
    "edge_density": "Document edge contour density",
    "low_resolution": "Sub-standard scan resolution (<500x350)",
    "aspect_ratio": "Page width-to-height aspect ratio",
    "has_editor_software": "Image/PDF editing software metadata tag",
    "is_pdf": "PDF container format indicator",
    "pdf_revisions": "Incremental PDF revision markers (%%EOF)",
    "ocr_checked": "Text extracted and cross-checked",
    "ocr_consistency": "Declared detail vs OCR text match ratio",
}

DEFAULT_FEATURES: dict[str, float] = {
    "ela_mean": 4.0,
    "ela_max": 20.0,
    "ela_block_cv": 0.3,
    "noise_cv": 0.6,
    "edge_density": 0.08,
    "low_resolution": 0.0,
    "aspect_ratio": 1.4,
    "has_editor_software": 0.0,
    "is_pdf": 0.0,
    "pdf_revisions": 0.0,
    "ocr_checked": 0.0,
    "ocr_consistency": 1.0,
}


def sanitize_features(raw: Mapping[str, float] | None) -> dict[str, float]:
    """Return a bounded, complete feature dictionary matching FEATURE_NAMES order."""
    src = raw or {}
    clean: dict[str, float] = {}
    for name in FEATURE_NAMES:
        val = src.get(name, DEFAULT_FEATURES[name])
        try:
            num = float(val)
        except (TypeError, ValueError):
            num = DEFAULT_FEATURES[name]
        if num != num:  # NaN guard
            num = DEFAULT_FEATURES[name]
        clean[name] = round(max(-10.0, min(1000.0, num)), 4)
    return clean


def dict_to_vector(features: Mapping[str, float] | None) -> list[float]:
    clean = sanitize_features(features)
    return [clean[name] for name in FEATURE_NAMES]
