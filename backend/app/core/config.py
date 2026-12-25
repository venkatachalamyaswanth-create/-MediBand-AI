import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")

APP_ENV = os.getenv("APP_ENV", "development").lower()
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR / 'mediband.db'}")
SECRET_KEY = os.getenv("JWT_SECRET_KEY", "development-only-change-before-deploy-2026")
if APP_ENV == "production" and SECRET_KEY == "development-only-change-before-deploy-2026":
    raise RuntimeError("JWT_SECRET_KEY must be configured in production")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "45"))
CAPSULE_ENCRYPTION_KEY = os.getenv("CAPSULE_ENCRYPTION_KEY", "")
if APP_ENV == "production" and not CAPSULE_ENCRYPTION_KEY:
    raise RuntimeError("CAPSULE_ENCRYPTION_KEY must be configured in production")
UPLOAD_DIR = Path(os.getenv("UPLOAD_DIR", str(BASE_DIR / "uploads")))
MAX_UPLOAD_BYTES = int(os.getenv("MAX_UPLOAD_BYTES", str(15 * 1024 * 1024)))
CORS_ORIGINS = [origin.strip() for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if origin.strip()]

DEMO_PASSWORD = os.getenv("DEMO_PASSWORD", "Demo-Only-2026!")
