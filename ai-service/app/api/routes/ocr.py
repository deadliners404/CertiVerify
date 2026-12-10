from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.api.routes import read_validated_upload, require_internal_secret
from app.models.schemas import ExpectedMetadata, OCRResult
from app.services.ocr_service import run_ocr

router = APIRouter(prefix="/api/ocr", tags=["OCR"])


@router.post("/extract", response_model=OCRResult, dependencies=[Depends(require_internal_secret)])
async def extract_certificate_text(
    file: UploadFile = File(...),
    student_name: str | None = Form(default=None),
    enrollment_no: str | None = Form(default=None),
    title: str | None = Form(default=None),
    issuer: str | None = Form(default=None),
    issue_date: str | None = Form(default=None),
    external_cert_id: str | None = Form(default=None),
) -> OCRResult:
    file_bytes, filename, content_type = await read_validated_upload(file)
    expected = ExpectedMetadata(
        student_name=student_name,
        enrollment_no=enrollment_no,
        title=title,
        issuer=issuer,
        issue_date=issue_date,
        external_cert_id=external_cert_id,
    )
    return run_ocr(file_bytes, filename=filename, content_type=content_type, expected=expected)
