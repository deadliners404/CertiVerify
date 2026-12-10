import sys
from pathlib import Path

# Add ai-service/ to Python path so Vercel executes the exact same FastAPI app as local dev.
AI_SERVICE_DIR = str(Path(__file__).resolve().parent.parent / "ai-service")
if AI_SERVICE_DIR not in sys.path:
    sys.path.insert(0, AI_SERVICE_DIR)

from app.main import app  # noqa: E402,F401
