import hmac
from fastapi import Header, HTTPException, UploadFile

from app.core.config import settings

SUPPORTED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff", ".tif", ".pdf"}
CHUNK_SIZE_BYTES = 64 * 1024


def _sniff_magic_mime(data: bytes) -> str | None:
    if data.startswith(b"%PDF"):
        return "application/pdf"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data.startswith(b"BM"):
        return "image/bmp"
    if data.startswith((b"II*\x00", b"MM\x00*")):
        return "image/tiff"
    return None


async def read_validated_upload(file: UploadFile) -> tuple[bytes, str, str]:
    """Stream an uploaded certificate up to MAX_FILE_SIZE_BYTES and validate content by magic bytes."""
    filename = file.filename or "certificate"
    chunks: list[bytes] = []
    total = 0

    while True:
        chunk = await file.read(CHUNK_SIZE_BYTES)
        if not chunk:
            break
        total += len(chunk)
        if total > settings.MAX_FILE_SIZE_BYTES:
            raise HTTPException(status_code=413, detail="Uploaded file exceeds maximum allowed size.")
        chunks.append(chunk)

    data = b"".join(chunks)
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    sniffed = _sniff_magic_mime(data)
    if not sniffed:
        raise HTTPException(
            status_code=400,
            detail="Unsupported or invalid file content. Upload genuine PDF, JPG, PNG, or WEBP.",
        )

    return data, filename, sniffed


def require_internal_secret(x_ai_secret: str | None = Header(default=None)) -> None:
    """Enforce internal service token. Fails closed in serverless/production if unconfigured."""
    expected = settings.INTERNAL_SECRET
    if not expected:
        if settings.IS_SERVERLESS:
            raise HTTPException(status_code=503, detail="AI service internal authentication is not configured.")
        return
    if not x_ai_secret or not hmac.compare_digest(x_ai_secret, expected):
        raise HTTPException(status_code=403, detail="Forbidden: invalid AI service secret.")
