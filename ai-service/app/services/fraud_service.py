import io
import re

import numpy as np
from PIL import ExifTags, Image, ImageChops, ImageOps

from app.ml.predictor import predict_fraud
from app.models.schemas import FraudAnalysisResult, OCRResult
from app.services.ocr_service import is_pdf_bytes

EDITING_SOFTWARE_KEYWORDS = [
    "photoshop",
    "gimp",
    "illustrator",
    "coreldraw",
    "pixlr",
    "snapseed",
    "picsart",
    "paint.net",
    "ms paint",
    "lightroom",
    "affinity",
    "fotor",
    "canva",
    "ilovepdf",
    "sejda",
    "foxit phantom",
]


def _extract_image_metadata_tags(image: Image.Image) -> dict[str, str]:
    tags: dict[str, str] = {}
    for k, v in image.info.items():
        if isinstance(v, (str, int, float)):
            tags[str(k)] = str(v)[:200]
    try:
        exif = image.getexif()
        if exif:
            for tag_id, val in exif.items():
                name = ExifTags.TAGS.get(tag_id, str(tag_id))
                if isinstance(val, (str, int, float)):
                    tags[str(name)] = str(val)[:200]
    except Exception:
        pass
    return tags


def compute_phash(rgb_image: Image.Image) -> str | None:
    """Compute a 256-bit difference hash (dHash) over trimmed ink bounds for duplicate lookup."""
    try:
        gray = rgb_image.convert("L")
        bg = Image.new("L", gray.size, 255)
        diff = ImageChops.difference(gray, bg)
        bbox = diff.point(lambda p: 255 if p > 12 else 0).getbbox()
        cropped = gray.crop(bbox) if bbox else gray
        resized = cropped.resize((17, 16), Image.Resampling.BILINEAR)
        arr = np.asarray(resized, dtype=np.uint8)
        bits = (arr[:, :-1] > arr[:, 1:]).astype(np.uint8).flatten()
        bit_str = "".join("1" if b else "0" for b in bits)
        return f"{int(bit_str, 2):064x}"
    except Exception:
        return None


def _compute_ela_metrics(rgb_image: Image.Image) -> tuple[float, float, float]:
    """Compute JPEG Error Level Analysis (ELA) mean, max, and 4x4 block variance ratio."""
    buf = io.BytesIO()
    rgb_image.save(buf, format="JPEG", quality=90)
    buf.seek(0)
    recompressed = Image.open(buf).convert("RGB")

    orig_arr = np.asarray(rgb_image, dtype=np.float32)
    recomp_arr = np.asarray(recompressed, dtype=np.float32)
    diff = np.abs(orig_arr - recomp_arr)

    ela_mean = float(np.mean(diff))
    ela_max = float(np.max(diff))

    gray_diff = np.mean(diff, axis=2)
    h, w = gray_diff.shape
    bh = max(h // 4, 1)
    bw = max(w // 4, 1)
    block_means = [
        float(np.mean(gray_diff[r * bh : (r + 1) * bh, c * bw : (c + 1) * bw]))
        for r in range(4)
        for c in range(4)
        if gray_diff[r * bh : (r + 1) * bh, c * bw : (c + 1) * bw].size > 0
    ]

    if block_means and np.mean(block_means) > 0.05:
        ela_block_cv = float(np.std(block_means) / np.mean(block_means))
    else:
        ela_block_cv = 0.0

    return round(ela_mean, 3), round(ela_max, 3), round(ela_block_cv, 3)


def _compute_noise_and_edge_metrics(rgb_image: Image.Image) -> tuple[float, float]:
    """Compute 4x4 Laplacian noise variance consistency and Sobel gradient edge density."""
    gray = np.asarray(rgb_image.convert("L"), dtype=np.float64)
    if gray.shape[0] < 8 or gray.shape[1] < 8:
        return 0.0, 0.0

    # Discrete 2D 4-neighbor Laplacian kernel via vectorized slicing
    lap = (
        gray[:-2, 1:-1]
        + gray[2:, 1:-1]
        + gray[1:-1, :-2]
        + gray[1:-1, 2:]
        - 4.0 * gray[1:-1, 1:-1]
    )

    h, w = lap.shape
    bh = max(h // 4, 1)
    bw = max(w // 4, 1)
    cell_vars = [
        float(np.var(lap[r * bh : (r + 1) * bh, c * bw : (c + 1) * bw]))
        for r in range(4)
        for c in range(4)
        if lap[r * bh : (r + 1) * bh, c * bw : (c + 1) * bw].size > 0
    ]

    if cell_vars and np.mean(cell_vars) > 1.0:
        noise_cv = float(np.std(cell_vars) / np.mean(cell_vars))
    else:
        noise_cv = 0.0

    # 3x3 Sobel gradient magnitude via vectorized slicing
    gx = (
        -gray[:-2, :-2] + gray[:-2, 2:]
        - 2.0 * gray[1:-1, :-2] + 2.0 * gray[1:-1, 2:]
        - gray[2:, :-2] + gray[2:, 2:]
    )
    gy = (
        -gray[:-2, :-2] - 2.0 * gray[:-2, 1:-1] - gray[:-2, 2:]
        + gray[2:, :-2] + 2.0 * gray[2:, 1:-1] + gray[2:, 2:]
    )
    grad_mag = np.hypot(gx, gy)
    edge_density = float(np.count_nonzero(grad_mag > 120.0)) / float(grad_mag.size or 1)
    return round(noise_cv, 3), round(edge_density, 4)


def _analyze_pdf_forensics(
    file_bytes: bytes,
    ocr_result: OCRResult | None,
    ocr_consistency_override: float | None = None,
) -> FraudAnalysisResult:
    raw_text = file_bytes.decode("latin-1", errors="ignore")
    flags: list[str] = []

    producer_match = re.search(r"/Producer\s*\(([^()]{1,150})\)", raw_text)
    creator_match = re.search(r"/Creator\s*\(([^()]{1,150})\)", raw_text)
    producer = producer_match.group(1).strip() if producer_match else ""
    creator = creator_match.group(1).strip() if creator_match else ""
    software_combined = f"{producer} {creator}".strip()

    has_editor = False
    for kw in EDITING_SOFTWARE_KEYWORDS:
        if kw in software_combined.lower():
            has_editor = True
            flags.append(f"PDF metadata references editing tool: '{software_combined}'.")
            break

    eof_count = raw_text.count("%%EOF")
    if eof_count > 2:
        flags.append(f"PDF contains {eof_count} incremental revision markers (%%EOF).")

    eff_consistency = (
        ocr_consistency_override
        if ocr_consistency_override is not None
        else (ocr_result.consistency_score if ocr_result else None)
    )
    ocr_checked = 1.0 if eff_consistency is not None else 0.0
    ocr_ratio = (eff_consistency / 100.0) if eff_consistency is not None else 1.0

    if eff_consistency is not None and eff_consistency < 50.0:
        mismatched = ", ".join(ocr_result.mismatched_fields) if ocr_result and ocr_result.mismatched_fields else "fields"
        flags.append(f"Low OCR metadata match ({eff_consistency}%): check {mismatched}.")
    elif eff_consistency is not None and eff_consistency < 80.0:
        mismatched = ", ".join(ocr_result.mismatched_fields) if ocr_result and ocr_result.mismatched_fields else "fields"
        flags.append(f"Partial OCR metadata match ({eff_consistency}%): verify {mismatched}.")

    features = {
        "ela_mean": 0.0,
        "ela_max": 0.0,
        "ela_block_cv": 0.0,
        "noise_cv": 0.0,
        "edge_density": 0.0,
        "low_resolution": 0.0,
        "aspect_ratio": 0.71,
        "has_editor_software": 1.0 if has_editor else 0.0,
        "is_pdf": 1.0,
        "pdf_revisions": float(eof_count),
        "ocr_checked": ocr_checked,
        "ocr_consistency": round(ocr_ratio, 3),
    }

    ml_pred = predict_fraud(features)
    risk_score = round(ml_pred.ml_risk_score, 1)

    if not flags:
        if risk_score >= 30.0:
            flags.append("ML classifier detected subtle structural risk cues in PDF metadata/revisions.")
        else:
            flags.append("No structural PDF tampering indicators detected.")

    risk_level = "high" if risk_score >= 65 else "medium" if risk_score >= 30 else "low"
    return FraudAnalysisResult(
        risk_score=risk_score,
        authenticity_score=round(100.0 - risk_score, 1),
        risk_level=risk_level,
        phash=None,
        flags=flags,
        metrics={
            "producer": producer or None,
            "creator": creator or None,
            "incrementalRevisions": eof_count,
            "fileSizeKB": round(len(file_bytes) / 1024.0, 1),
            "mlProbability": ml_pred.fraud_probability,
        },
        file_type="pdf",
        ml=ml_pred,
    )


def analyze_fraud(
    file_bytes: bytes,
    filename: str = "",
    content_type: str = "",
    ocr_result: OCRResult | None = None,
    ocr_consistency_override: float | None = None,
) -> FraudAnalysisResult:
    """Extract ELA, noise, EXIF/PDF signals and score document fraud risk via trained ML model."""
    if is_pdf_bytes(file_bytes, filename, content_type):
        return _analyze_pdf_forensics(file_bytes, ocr_result, ocr_consistency_override=ocr_consistency_override)

    image = Image.open(io.BytesIO(file_bytes))
    metadata_tags = _extract_image_metadata_tags(image)
    rgb_image = ImageOps.exif_transpose(image).convert("RGB")
    width, height = rgb_image.size

    # Downsample huge uploads slightly for fast ELA & spatial convolution under serverless timeouts.
    work_image = rgb_image
    if max(width, height) > 1400:
        scale = 1400.0 / max(width, height)
        work_image = rgb_image.resize((int(width * scale), int(height * scale)), Image.Resampling.BILINEAR)

    ela_mean, ela_max, ela_block_cv = _compute_ela_metrics(work_image)
    noise_cv, edge_density = _compute_noise_and_edge_metrics(work_image)
    phash = compute_phash(work_image)

    flags: list[str] = []
    software_val = " ".join(
        str(metadata_tags.get(k, ""))
        for k in ("Software", "software", "Creator", "CreatorTool", "ProcessingSoftware")
    ).strip()

    has_editor = False
    if software_val:
        lowered_sw = software_val.lower()
        for kw in EDITING_SOFTWARE_KEYWORDS:
            if kw in lowered_sw:
                has_editor = True
                flags.append(f"Image metadata indicates editing software ({software_val}).")
                break

    low_res = width < 500 or height < 350
    if low_res:
        flags.append(f"Low resolution image ({width}x{height}px) reduces verification reliability.")

    if ela_max > 55.0 and ela_block_cv > 0.85:
        flags.append(f"Localized ELA compression anomaly detected (max={ela_max}, blockCV={ela_block_cv}).")
    elif ela_mean > 14.0:
        flags.append(f"Elevated global compression artifacts detected (ELA mean={ela_mean}).")

    if noise_cv > 1.8:
        flags.append(f"Inconsistent spatial Laplacian noise across blocks (CV={noise_cv}).")

    eff_consistency = (
        ocr_consistency_override
        if ocr_consistency_override is not None
        else (ocr_result.consistency_score if ocr_result else None)
    )
    ocr_checked = 1.0 if eff_consistency is not None else 0.0
    ocr_ratio = (eff_consistency / 100.0) if eff_consistency is not None else 1.0

    if eff_consistency is not None and eff_consistency < 50.0:
        mismatched = ", ".join(ocr_result.mismatched_fields) if ocr_result and ocr_result.mismatched_fields else "fields"
        flags.append(f"Submitted student details differ from extracted text ({eff_consistency}% match; check {mismatched}).")
    elif eff_consistency is not None and eff_consistency < 80.0:
        mismatched = ", ".join(ocr_result.mismatched_fields) if ocr_result and ocr_result.mismatched_fields else "fields"
        flags.append(f"Partial text match ({eff_consistency}%); review {mismatched}.")

    features = {
        "ela_mean": ela_mean,
        "ela_max": ela_max,
        "ela_block_cv": ela_block_cv,
        "noise_cv": noise_cv,
        "edge_density": edge_density,
        "low_resolution": 1.0 if low_res else 0.0,
        "aspect_ratio": round(width / max(height, 1), 3),
        "has_editor_software": 1.0 if has_editor else 0.0,
        "is_pdf": 0.0,
        "pdf_revisions": 0.0,
        "ocr_checked": ocr_checked,
        "ocr_consistency": round(ocr_ratio, 3),
    }

    ml_pred = predict_fraud(features)
    risk_score = round(ml_pred.ml_risk_score, 1)

    if not flags:
        if risk_score >= 30.0:
            flags.append("ML classifier flagged combined forensic feature anomalies for manual inspection.")
        else:
            flags.append("No digital tampering indicators detected across ELA, noise, metadata, or ML checks.")

    risk_level = "high" if risk_score >= 65 else "medium" if risk_score >= 30 else "low"
    return FraudAnalysisResult(
        risk_score=risk_score,
        authenticity_score=round(100.0 - risk_score, 1),
        risk_level=risk_level,
        phash=phash,
        flags=flags,
        metrics={
            "resolution": f"{width}x{height}",
            "aspectRatio": round(width / max(height, 1), 2),
            "elaMean": ela_mean,
            "elaMax": ela_max,
            "elaBlockCV": ela_block_cv,
            "noiseVarianceCV": noise_cv,
            "edgeDensity": edge_density,
            "softwareTag": software_val or None,
            "fileSizeKB": round(len(file_bytes) / 1024.0, 1),
            "mlProbability": ml_pred.fraud_probability,
        },
        file_type="image",
        ml=ml_pred,
    )
