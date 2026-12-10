import hashlib
import hmac
import os
from pathlib import Path
import shutil


APP_DIR = Path(__file__).resolve().parent.parent
SERVICE_ROOT = APP_DIR.parent
PROJECT_ROOT = SERVICE_ROOT.parent
BUNDLED_ML_DIR = APP_DIR / "ml" / "artifacts"


def _load_env_defaults() -> None:
    """Populate missing env vars from local .env / server/.env files during local runs."""
    if os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"):
        return
    for candidate in (SERVICE_ROOT / ".env", PROJECT_ROOT / ".env", PROJECT_ROOT / "server" / ".env"):
        if not candidate.exists():
            continue
        try:
            for raw_line in candidate.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, val = line.split("=", 1)
                key = key.strip()
                val = val.strip().strip("'\"")
                if key and key not in os.environ:
                    os.environ[key] = val
        except Exception:
            continue


_load_env_defaults()


def _resolve_internal_secret() -> str:
    explicit = os.getenv("AI_INTERNAL_SECRET", "").strip()
    if explicit:
        return explicit
    jwt_secret = os.getenv("JWT_SECRET", "").strip()
    if jwt_secret:
        # Derive a distinct inter-service key rather than transmitting the raw JWT signing secret.
        return hmac.new(jwt_secret.encode("utf-8"), b"certiverify-python-internal", hashlib.sha256).hexdigest()
    return ""


class Settings:
    """Configuration settings for the CertiVerify Python AI & ML Service."""

    APP_NAME: str = "CertiVerify Python AI & ML Service"
    VERSION: str = "2.0.0"
    HOST: str = os.getenv("AI_HOST", "127.0.0.1")
    PORT: int = int(os.getenv("AI_PORT", "8000"))
    MAX_FILE_SIZE_BYTES: int = int(os.getenv("MAX_FILE_SIZE_BYTES", str(10 * 1024 * 1024)))
    TESSERACT_CMD: str = os.getenv("TESSERACT_CMD", "")
    INTERNAL_SECRET: str = _resolve_internal_secret()
    IS_SERVERLESS: bool = bool(os.getenv("VERCEL") or os.getenv("AWS_LAMBDA_FUNCTION_NAME"))
    ALLOWED_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "AI_ALLOWED_ORIGINS",
            "http://localhost:4000,http://127.0.0.1:4000,http://localhost:5173,http://127.0.0.1:5173",
        ).split(",")
        if origin.strip()
    ]

    @classmethod
    def artifacts_dir(cls) -> Path:
        custom = os.getenv("AI_ARTIFACTS_DIR")
        if custom:
            path = Path(custom)
        elif cls.IS_SERVERLESS:
            path = Path("/tmp/certiverify-ml")
        else:
            path = BUNDLED_ML_DIR
        path.mkdir(parents=True, exist_ok=True)
        return path

    @classmethod
    def resolve_tesseract_cmd(cls) -> str | None:
        if cls.TESSERACT_CMD and os.path.exists(cls.TESSERACT_CMD):
            return cls.TESSERACT_CMD
        found = shutil.which("tesseract")
        if found:
            return found
        common_win_paths = [
            r"C:\Program Files\Tesseract-OCR\tesseract.exe",
            r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
        ]
        for candidate in common_win_paths:
            if os.path.exists(candidate):
                return candidate
        return None


settings = Settings()
