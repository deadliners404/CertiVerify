# CertiVerify — Institutional Document Issuance & Verification Architecture

## Overview

CertiVerify combines cryptographic certificate integrity (RSA-2048 signatures, PAdES PDF signatures, and an append-only SHA-256 chain) with a Python Machine Learning forensics & OCR microservice (`ai-service/`) designed to run both locally and in serverless production.

## Directory Layout

- **`ai-service/`** — FastAPI + Python AI & Machine Learning Service
  - `app/main.py` — ASGI app with `/health` and `/api/...` routes (supports `/api/py/...` Vercel routing)
  - `app/ml/` — Pure-NumPy Random Forest (`CertiVerifyRandomForest`), 12-feature engineering (`features.py`), Stratified 5-Fold trainer (`trainer.py`), inference predictor (`predictor.py`), and TF-IDF + Naive Bayes intent classifier (`assistant_clf.py`)
  - `app/services/` — Pillow/NumPy Error Level Analysis (ELA), 4×4 Laplacian noise variance, Sobel edge density, dHash perceptual duplicate detection, PDF stream parsing, and optional `pytesseract` OCR
  - `app/api/routes/` — Modular routers (`ocr.py`, `fraud.py`, `ml.py`) protected by internal secret in serverless deployments
- **`server/`** — Node.js + Express + MongoDB Backend
  - `src/config/` — DB connection, departments, env loader
  - `src/controllers/` — Separated business logic (`authController`, `studentController`, `staffController`, `adminController`, `publicController`, `aiController`)
  - `src/routes/` — Clean Express route bindings (`*Routes.js`)
  - `src/models/` — Mongoose schemas including `MlSample` for persistent human-in-the-loop training samples
  - `src/services/` — RSA/PDF signing, verification, email, OTP, audit logging, and `ai/pythonClient.js`
- **`web/`** — React 18 + Vite + Tailwind CSS Frontend
  - `src/components/ui/` — Focused UI primitives (`ButtonsAndBranding`, `Forms`, `FeedbackAndStats`, `OverlaysAndTables`)
  - `src/components/ai/`, `src/components/charts/` — AI widgets & interactive SVG analytics
  - `src/context/` & `src/hooks/` — Auth, Theme, and Toast providers + hooks
  - `src/layouts/` — `PublicLayout`, `AuthLayout`, `DashboardShell`
  - `src/routes/` — `ProtectedRoute` guard
  - `src/pages/` — Organized by role (`auth/`, `public/`, `common/`, `student/`, `staff/`, `admin/`)
- **`api/`** — Unified Vercel serverless functions (`index.js` Node Express + `py_ai.py` Python FastAPI)

## Adaptive AI Model Learning Loop

1. **Feature Extraction & Prediction:** Uploaded documents run through Python ELA, Laplacian spatial noise consistency, metadata tags, PDF structure checks, and OCR consistency matching, producing a 12-feature vector scored by `CertiVerifyRandomForest`.
2. **Human-in-the-Loop Feedback:** When an HOD or Admin approves an application (`label = 0`), rejects it with tamper/mismatch cues (`label = 1`), or labels it directly in the Review workspace (`POST /api/ai/ml/feedback`), Node saves the labeled sample in MongoDB (`MlSample`) and synchronizes all samples to Python (`POST /api/ml/retrain`).
3. **Production Persistence:** Because serverless containers have ephemeral local storage, MongoDB (`MlSample`) acts as the canonical training store and seamlessly retrains/updates the Python model both locally and in production.

## Running Locally

```powershell
npm run setup
# Optional Python setup (already configured if ai-service/.venv exists)
cd ai-service; python -m venv .venv; .\.venv\Scripts\pip install -r requirements.txt
cd ..
npm run dev
```

- Web UI: `http://localhost:5173`
- Node Express API: `http://localhost:4000`
- Python AI & ML Service: `http://127.0.0.1:8000`
