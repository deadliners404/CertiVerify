import io
import re
import zlib
from typing import Any

import numpy as np
from PIL import Image, ImageFilter, ImageOps

from app.core.config import settings
from app.models.schemas import ExpectedMetadata, OCRResult

try:
    import pytesseract
except ImportError:  # Optional in serverless environments without Tesseract binary
    pytesseract = None

KNOWN_ISSUERS = [
    "government polytechnic",
    "msbte",
    "coursera",
    "nptel",
    "udemy",
    "edx",
    "google",
    "microsoft",
    "aws",
    "oracle",
    "cisco",
    "ibm",
    "internshala",
    "swayam",
]

DATE_PATTERNS = [
    r"\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b",
    r"\b\d{4}[/-]\d{1,2}[/-]\d{1,2}\b",
    r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2},?\s+\d{4}\b",
    r"\b\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{4}\b",
]

CERT_ID_PATTERNS = [
    r"(?:certificate\s*(?:id|no|number|#)|cert\s*(?:id|no|#)|enrollment\s*(?:no|number)?|credential\s*(?:id|code)|verify\s*id)\s*[:#-]?\s*([A-Z0-9][A-Z0-9/-]{4,32})",
    r"\b([A-Z]{2,6}/\d{4}/\d{3,6})\b",
    r"\b(CV-\d{4}-[A-Z0-9]{4,12})\b",
]

URL_PATTERN = r"https?://[^\s<>\"']+"


def is_pdf_bytes(file_bytes: bytes, filename: str = "", content_type: str = "") -> bool:
    if file_bytes:
        return file_bytes.startswith(b"%PDF")
    return filename.lower().endswith(".pdf") or content_type.lower() == "application/pdf"


def _extract_text_from_pdf_bytes(file_bytes: bytes) -> tuple[str, list[str]]:
    """Extract embedded text from uncompressed or Flate-compressed PDF content streams."""
    warnings: list[str] = []
    chunks: list[str] = []

    raw_latin = file_bytes.decode("latin-1", errors="ignore")
    stream_matches = re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", file_bytes, re.DOTALL)

    for match in stream_matches:
        stream_data = match.group(1)
        decoded = None
        try:
            decoded = zlib.decompress(stream_data).decode("latin-1", errors="ignore")
        except Exception:
            if b"Tj" in stream_data or b"TJ" in stream_data:
                decoded = stream_data.decode("latin-1", errors="ignore")

        if not decoded:
            continue

        for tj in re.findall(r"\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj", decoded):
            cleaned = re.sub(r"\\([()\\])", r"\1", tj).strip()
            if cleaned:
                chunks.append(cleaned)

        for tj_arr in re.findall(r"\[(.*?)\]\s*TJ", decoded, re.DOTALL):
            parts = re.findall(r"\(([^()\\]*(?:\\.[^()\\]*)*)\)", tj_arr)
            joined = "".join(re.sub(r"\\([()\\])", r"\1", p) for p in parts).strip()
            if joined:
                chunks.append(joined)

    if not chunks:
        info_strings = re.findall(r"/(?:Title|Subject|Author|Creator)\s*\(([^()]{3,160})\)", raw_latin)
        chunks.extend(s.strip() for s in info_strings if s.strip())
        if not chunks:
            warnings.append("PDF appears image-based or uses custom font encoding.")

    return "\n".join(chunks).strip(), warnings


def _preprocess_image_for_ocr(image: Image.Image) -> Image.Image:
    """Apply EXIF orientation, grayscale upscaling, gentle denoising, and Otsu contrast enhancement."""
    gray_img = ImageOps.exif_transpose(image).convert("L")
    w, h = gray_img.size
    if max(w, h) < 1200:
        scale = min(2.0, 1200.0 / max(w, h, 1))
        gray_img = gray_img.resize((int(w * scale), int(h * scale)), Image.Resampling.BICUBIC)

    blurred = gray_img.filter(ImageFilter.GaussianBlur(radius=0.7))
    smoothed = np.asarray(blurred, dtype=np.float32)

    # Otsu threshold cleanly separates dark ink from paper background.
    hist, bin_edges = np.histogram(smoothed, bins=256, range=(0, 256))
    total = smoothed.size
    sum_total = float(np.dot(np.arange(256), hist))
    sum_bg, w_bg, max_var, threshold = 0.0, 0, 0.0, 128
    for idx in range(256):
        w_bg += int(hist[idx])
        if w_bg == 0:
            continue
        w_fg = total - w_bg
        if w_fg == 0:
            break
        sum_bg += idx * float(hist[idx])
        m_bg = sum_bg / w_bg
        m_fg = (sum_total - sum_bg) / w_fg
        var_between = w_bg * w_fg * ((m_bg - m_fg) ** 2)
        if var_between > max_var:
            max_var = var_between
            threshold = idx

    binary = np.where(smoothed > threshold, 255, 0).astype(np.uint8)
    return Image.fromarray(binary, mode="L")


def _extract_structured_fields(text: str) -> dict[str, Any]:
    lowered = text.lower()
    dates: list[str] = []
    for pattern in DATE_PATTERNS:
        dates.extend(re.findall(pattern, text, flags=re.IGNORECASE))

    cert_ids: list[str] = []
    for pattern in CERT_ID_PATTERNS:
        cert_ids.extend(re.findall(pattern, text, flags=re.IGNORECASE))

    urls = re.findall(URL_PATTERN, text, flags=re.IGNORECASE)
    detected_issuers = [issuer.title() for issuer in KNOWN_ISSUERS if issuer in lowered]
    enrollments = re.findall(r"\b\d{6,14}\b", text)

    return {
        "detectedDates": list(dict.fromkeys(dates))[:5],
        "detectedCertificateIds": list(dict.fromkeys(cert_ids))[:5],
        "detectedEnrollments": list(dict.fromkeys(enrollments))[:5],
        "detectedUrls": list(dict.fromkeys(urls))[:5],
        "detectedIssuers": list(dict.fromkeys(detected_issuers))[:5],
    }


def _evaluate_consistency(text: str, expected: ExpectedMetadata | None) -> tuple[float | None, list[str], list[str]]:
    if not expected or not text.strip():
        return None, [], []

    normalized_text = re.sub(r"\s+", " ", text.lower())
    compact_text = re.sub(r"[^a-z0-9]", "", normalized_text)

    checks: list[tuple[str, str | None]] = [
        ("studentName", expected.student_name),
        ("enrollmentNo", expected.enrollment_no),
        ("title", expected.title),
        ("issuer", expected.issuer),
        ("externalCertId", expected.external_cert_id),
    ]

    matched: list[str] = []
    mismatched: list[str] = []

    for field_name, raw_value in checks:
        if not raw_value or not raw_value.strip():
            continue
        value = raw_value.strip().lower()

        if field_name in ("externalCertId", "enrollmentNo"):
            clean_val = re.sub(r"[^a-z0-9]", "", value)
            if clean_val and (value in normalized_text or clean_val in compact_text):
                matched.append(field_name)
            else:
                mismatched.append(field_name)
        else:
            tokens = [t for t in re.split(r"[\s,.-]+", value) if len(t) >= 3]
            if not tokens:
                continue
            hits = sum(1 for tok in tokens if tok in normalized_text)
            if (hits / len(tokens)) >= 0.5:
                matched.append(field_name)
            else:
                mismatched.append(field_name)

    total = len(matched) + len(mismatched)
    if total == 0:
        return None, matched, mismatched

    score = round((len(matched) / total) * 100.0, 1)
    return score, matched, mismatched


def run_ocr(
    file_bytes: bytes,
    filename: str = "",
    content_type: str = "",
    expected: ExpectedMetadata | None = None,
) -> OCRResult:
    """Run PDF stream extraction or pytesseract OCR and cross-check expected student metadata."""
    warnings: list[str] = []

    if is_pdf_bytes(file_bytes, filename, content_type):
        extracted_text, pdf_warnings = _extract_text_from_pdf_bytes(file_bytes)
        warnings.extend(pdf_warnings)
        extracted_fields = _extract_structured_fields(extracted_text)
        score, matched, mismatched = _evaluate_consistency(extracted_text, expected)
        words = [w for w in extracted_text.split() if w.strip()]
        return OCRResult(
            ocr_available=bool(extracted_text),
            ocr_engine="pdf-stream-parser",
            extracted_text=extracted_text[:4000],
            ocr_confidence=95.0 if extracted_text else None,
            word_count=len(words),
            extracted_fields=extracted_fields,
            consistency_score=score,
            matched_fields=matched,
            mismatched_fields=mismatched,
            warnings=warnings,
        )

    tesseract_cmd = settings.resolve_tesseract_cmd() if pytesseract is not None else None
    if pytesseract is None or not tesseract_cmd:
        warnings.append("Tesseract OCR unavailable on host; image forensics and ML risk scoring ran normally.")
        return OCRResult(
            ocr_available=False,
            ocr_engine="tesseract-unavailable",
            warnings=warnings,
        )

    pytesseract.pytesseract.tesseract_cmd = tesseract_cmd
    try:
        image = Image.open(io.BytesIO(file_bytes))
        processed = _preprocess_image_for_ocr(image)
        data = pytesseract.image_to_data(processed, output_type=pytesseract.Output.DICT)
        raw_text = pytesseract.image_to_string(processed).strip()

        confidences = [
            float(c)
            for c, txt in zip(data.get("conf", []), data.get("text", []))
            if str(txt).strip() and float(c) >= 0
        ]
        avg_conf = round(sum(confidences) / len(confidences), 1) if confidences else None
        words = [w for w in raw_text.split() if w.strip()]
        extracted_fields = _extract_structured_fields(raw_text)
        score, matched, mismatched = _evaluate_consistency(raw_text, expected)

        if not raw_text:
            warnings.append("No legible text could be extracted from the image.")

        return OCRResult(
            ocr_available=bool(raw_text),
            ocr_engine="pytesseract" if raw_text else "pytesseract-empty",
            extracted_text=raw_text[:4000],
            ocr_confidence=avg_conf if raw_text else None,
            word_count=len(words),
            extracted_fields=extracted_fields,
            consistency_score=score,
            matched_fields=matched,
            mismatched_fields=mismatched,
            warnings=warnings,
        )
    except Exception as exc:
        warnings.append(f"OCR processing failed cleanly: {exc}")
        return OCRResult(ocr_available=False, ocr_engine="pytesseract-error", warnings=warnings)
