from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile

from app.api.routes import read_validated_upload, require_internal_secret
from app.models.schemas import CombinedVerificationResponse, ExpectedMetadata, FraudAnalysisResult
from app.services.fraud_service import analyze_fraud
from app.services.ocr_service import run_ocr

router = APIRouter(tags=["Verification & Fraud Forensics"])


@router.post("/api/fraud/analyze", response_model=FraudAnalysisResult, dependencies=[Depends(require_internal_secret)])
async def analyze_certificate_fraud(
    file: UploadFile = File(...),
    ocr_consistency_override: float | None = Form(default=None),
) -> FraudAnalysisResult:
    file_bytes, filename, content_type = await read_validated_upload(file)
    try:
        return analyze_fraud(
            file_bytes,
            filename=filename,
            content_type=content_type,
            ocr_consistency_override=ocr_consistency_override,
        )
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Unable to process file: {exc}") from exc


@router.post("/api/verify/analyze", response_model=CombinedVerificationResponse, dependencies=[Depends(require_internal_secret)])
async def analyze_certificate_combined(
    file: UploadFile = File(...),
    student_name: str | None = Form(default=None),
    enrollment_no: str | None = Form(default=None),
    title: str | None = Form(default=None),
    issuer: str | None = Form(default=None),
    issue_date: str | None = Form(default=None),
    external_cert_id: str | None = Form(default=None),
    ocr_consistency_override: float | None = Form(default=None),
) -> CombinedVerificationResponse:
    file_bytes, filename, content_type = await read_validated_upload(file)
    expected = ExpectedMetadata(
        student_name=student_name,
        enrollment_no=enrollment_no,
        title=title,
        issuer=issuer,
        issue_date=issue_date,
        external_cert_id=external_cert_id,
    )
    try:
        ocr_result = run_ocr(file_bytes, filename=filename, content_type=content_type, expected=expected)
        fraud_result = analyze_fraud(
            file_bytes,
            filename=filename,
            content_type=content_type,
            ocr_result=ocr_result,
            ocr_consistency_override=ocr_consistency_override,
        )
        return CombinedVerificationResponse(filename=filename, ocr=ocr_result, fraud=fraud_result)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Verification analysis failed: {exc}") from exc
