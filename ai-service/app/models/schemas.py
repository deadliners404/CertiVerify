from typing import Any, Literal
from pydantic import BaseModel, Field


class ExpectedMetadata(BaseModel):
    student_name: str | None = None
    enrollment_no: str | None = None
    title: str | None = None
    issuer: str | None = None
    issue_date: str | None = None
    external_cert_id: str | None = None


class OCRResult(BaseModel):
    ocr_available: bool = False
    ocr_engine: str = "unavailable"
    extracted_text: str = ""
    ocr_confidence: float | None = None
    word_count: int = 0
    extracted_fields: dict[str, Any] = Field(default_factory=dict)
    consistency_score: float | None = None
    matched_fields: list[str] = Field(default_factory=list)
    mismatched_fields: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)


class MLFactor(BaseModel):
    feature: str
    label: str
    value: float
    importance: float
    impact: Literal["risk", "safe", "neutral"] = "neutral"


class MLPrediction(BaseModel):
    model_used: bool = True
    model_name: str = "RandomForestClassifier"
    model_version: str = "2.0.0"
    feedback_samples: int = 0
    fraud_probability: float = Field(ge=0.0, le=1.0)
    ml_risk_score: float = Field(ge=0.0, le=100.0)
    predicted_label: int = Field(ge=0, le=1)
    top_factors: list[MLFactor] = Field(default_factory=list)
    features: dict[str, float] = Field(default_factory=dict)


class FraudAnalysisResult(BaseModel):
    risk_score: float = Field(ge=0.0, le=100.0)
    authenticity_score: float = Field(ge=0.0, le=100.0)
    risk_level: Literal["low", "medium", "high"]
    phash: str | None = None
    flags: list[str] = Field(default_factory=list)
    metrics: dict[str, Any] = Field(default_factory=dict)
    file_type: str = "image"
    ml: MLPrediction | None = None


class CombinedVerificationResponse(BaseModel):
    status: str = "success"
    filename: str
    ocr: OCRResult
    fraud: FraudAnalysisResult


class FeedbackSampleInput(BaseModel):
    features: dict[str, float]
    label: Literal[0, 1]
    source: str = "reviewer_decision"
    application_id: str | None = None
    document_type: str | None = None
    note: str | None = None
    retrain: bool = True


class RetrainRequest(BaseModel):
    feedback_samples: list[FeedbackSampleInput] | None = None
    use_existing_feedback: bool = True


class MLModelStatus(BaseModel):
    status: str = "ready"
    model_name: str
    model_version: str
    feature_count: int
    feature_names: list[str]
    baseline_samples: int
    feedback_samples: int
    total_samples: int
    cv_accuracy: float
    cv_f1: float
    trained_at: str
    serverless_mode: bool = False


class AssistantClassifyRequest(BaseModel):
    question: str = Field(min_length=2, max_length=500)


class AssistantClassifyResponse(BaseModel):
    topic: str
    confidence: float
    candidates: list[dict[str, Any]] = Field(default_factory=list)
    model_name: str = "TfidfLogisticClassifier"
