from contextlib import asynccontextmanager
from urllib.parse import parse_qs

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.fraud import router as fraud_router
from app.api.routes.ml import router as ml_router
from app.api.routes.ocr import router as ocr_router
from app.core.config import settings
from app.ml.predictor import get_model_status


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Preload or train the ML fraud classifier at startup so first inference is fast.
    get_model_status()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    description="Python OCR, Image Forensics, and Adaptive Machine Learning Service for CertiVerify.",
    version=settings.VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def normalize_vercel_python_path(request, call_next):
    """Support both standalone /api/... paths and Vercel /api/py/... or /api/py_ai?__path= rewrites."""
    path = request.scope.get("path", "/")
    if path == "/api/py_ai":
        qs = parse_qs(request.scope.get("query_string", b"").decode("utf-8", errors="ignore"))
        sub = (qs.get("__path") or [""])[0].lstrip("/")
    elif path.startswith("/api/py/"):
        sub = path[len("/api/py/") :].lstrip("/")
    else:
        sub = None

    if sub is not None:
        if sub.startswith("api/"):
            sub = sub[len("api/") :]
        request.scope["path"] = "/health" if sub in ("", "health") else f"/api/{sub}"
    return await call_next(request)


app.include_router(ocr_router)
app.include_router(fraud_router)
app.include_router(ml_router)


@app.get("/")
def home():
    return {
        "status": "success",
        "message": "CertiVerify Python AI & ML Service is active.",
        "version": settings.VERSION,
    }


@app.get("/health")
def health_check():
    ml_meta = get_model_status()
    return {
        "status": "success",
        "service": "certiverify-python-ai",
        "tesseractAvailable": bool(settings.resolve_tesseract_cmd()),
        "mlReady": True,
        "modelName": ml_meta.get("model_name"),
        "modelVersion": ml_meta.get("model_version"),
        "totalSamples": ml_meta.get("total_samples"),
        "feedbackSamples": ml_meta.get("feedback_samples"),
        "cvAccuracy": ml_meta.get("cv_accuracy"),
        "serverlessMode": settings.IS_SERVERLESS,
    }
