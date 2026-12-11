import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env if present
env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(dotenv_path=env_path)

BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)

# Port specification strictly required by user
PORT: int = int(os.getenv("PORT", "8001"))
HOST: str = os.getenv("HOST", "127.0.0.1")

# Allowed CORS origins (strictly user-specified frontend port 5174)
CORS_ORIGINS = [
    "http://localhost:5174",
    "http://127.0.0.1:5174",
]

# Gemini Configuration
GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "") or os.getenv("GOOGLE_API_KEY", "")
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

# YOLO & EasyOCR Configuration
YOLO_MODEL_PATH: str = os.getenv("YOLO_MODEL_PATH", "yolov8n.pt")
CONFIDENCE_THRESHOLD: float = float(os.getenv("CONFIDENCE_THRESHOLD", "0.45"))
OCR_CONFIDENCE_THRESHOLD: float = float(os.getenv("OCR_CONFIDENCE_THRESHOLD", "0.30"))

# Ensure YOLO config directory is inside project directory
os.environ["YOLO_CONFIG_DIR"] = str(BASE_DIR / ".ultralytics")

