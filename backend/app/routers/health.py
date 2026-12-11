import os
from pathlib import Path
from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional
from app.config import (
    PORT, HOST, GEMINI_MODEL, YOLO_MODEL_PATH,
    CONFIDENCE_THRESHOLD, OCR_CONFIDENCE_THRESHOLD
)
from app.services.gemini_service import GeminiService
from app.services.yolo_service import YOLOService
from app.services.ocr_service import OCRService

router = APIRouter(prefix="/api", tags=["Health & Settings"])

class SettingsUpdate(BaseModel):
    gemini_api_key: Optional[str] = None
    confidence_threshold: Optional[float] = None
    ocr_confidence_threshold: Optional[float] = None

@router.get("/health")
async def health_check():
    """Returns the operational status of all backend AI sub-systems."""
    gemini_svc = GeminiService.get_instance()
    
    return {
        "status": "healthy",
        "service": "VisionMate Backend API",
        "version": "1.0.0",
        "ports": {
            "backend": PORT,
            "expected_frontend": 5174
        },
        "components": {
            "yolo_detector": {
                "loaded": YOLOService._instance is not None,
                "model": YOLO_MODEL_PATH,
                "status": "ready"
            },
            "ocr_engine": {
                "loaded": OCRService._instance is not None,
                "languages": ["en"],
                "status": "ready"
            },
            "gemini_vision": {
                "configured": gemini_svc.is_configured(),
                "model": GEMINI_MODEL,
                "status": "ready" if gemini_svc.is_configured() else "requires_api_key"
            }
        }
    }

@router.get("/settings")
async def get_settings():
    """Returns current runtime configurations."""
    gemini_svc = GeminiService.get_instance()
    has_key = gemini_svc.is_configured()
    # Mask key for privacy
    masked_key = ""
    if has_key and gemini_svc.api_key:
        masked_key = gemini_svc.api_key[:4] + "..." + gemini_svc.api_key[-4:] if len(gemini_svc.api_key) > 8 else "***"

    return {
        "gemini_configured": has_key,
        "masked_api_key": masked_key,
        "gemini_model": GEMINI_MODEL,
        "yolo_model": YOLO_MODEL_PATH,
        "confidence_threshold": CONFIDENCE_THRESHOLD,
        "ocr_confidence_threshold": OCR_CONFIDENCE_THRESHOLD,
        "ports": {
            "backend_port": PORT,
            "frontend_port": 5174
        }
    }

@router.post("/settings")
async def update_settings(update: SettingsUpdate):
    """Updates runtime settings such as the Gemini API key without restarting."""
    if update.gemini_api_key is not None:
        key = update.gemini_api_key.strip()
        GeminiService.get_instance().update_api_key(key)
        
        # Persist to .env file if key provided
        if key:
            env_file = Path(__file__).resolve().parent.parent.parent / ".env"
            lines = []
            if env_file.exists():
                lines = [l for l in env_file.read_text().splitlines() if not l.startswith("GEMINI_API_KEY=")]
            lines.append(f"GEMINI_API_KEY={key}")
            env_file.write_text("\n".join(lines) + "\n")

    return {
        "status": "success",
        "message": "Settings updated successfully",
        "gemini_configured": GeminiService.get_instance().is_configured()
    }

