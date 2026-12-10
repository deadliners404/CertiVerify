from fastapi import APIRouter, Depends

from app.api.routes import require_internal_secret
from app.ml.assistant_clf import classify_question
from app.ml.predictor import (
    get_model_status,
    predict_fraud,
    record_feedback_and_retrain,
    reload_after_training,
)
from app.models.schemas import (
    AssistantClassifyRequest,
    AssistantClassifyResponse,
    FeedbackSampleInput,
    MLModelStatus,
    MLPrediction,
    RetrainRequest,
)

router = APIRouter(tags=["Machine Learning"])


@router.get("/api/ml/status", response_model=MLModelStatus, dependencies=[Depends(require_internal_secret)])
def ml_status() -> MLModelStatus:
    meta = get_model_status()
    return MLModelStatus(**meta)


@router.post("/api/ml/predict-features", response_model=MLPrediction, dependencies=[Depends(require_internal_secret)])
def ml_predict_features(features: dict[str, float]) -> MLPrediction:
    return predict_fraud(features)


@router.post("/api/ml/feedback", dependencies=[Depends(require_internal_secret)])
def ml_submit_feedback(payload: FeedbackSampleInput) -> dict:
    entry, meta = record_feedback_and_retrain(
        features=payload.features,
        label=payload.label,
        source=payload.source,
        note=payload.note,
        retrain=payload.retrain,
    )
    return {
        "status": "learned" if payload.retrain else "queued",
        "recordedLabel": entry["label"],
        "model": meta,
    }


@router.post("/api/ml/retrain", response_model=MLModelStatus, dependencies=[Depends(require_internal_secret)])
def ml_retrain(payload: RetrainRequest | None = None) -> MLModelStatus:
    req = payload or RetrainRequest()
    external = [item.model_dump() for item in (req.feedback_samples or [])]
    meta = reload_after_training(
        external_feedback_samples=external if external else None,
        use_existing_feedback=req.use_existing_feedback,
    )
    return MLModelStatus(**meta)


@router.post("/api/assistant/classify", response_model=AssistantClassifyResponse, dependencies=[Depends(require_internal_secret)])
def ml_classify_assistant(payload: AssistantClassifyRequest) -> AssistantClassifyResponse:
    return classify_question(payload.question)
