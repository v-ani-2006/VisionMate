import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import CORS_ORIGINS, PORT
from app.routers import detection, scene, ocr, vqa, voice, health
from app.services.yolo_service import YOLOService
from app.services.ocr_service import OCRService
from app.services.gemini_service import GeminiService

# Configure logging — INFO shows per-frame detections; set DEBUG for image decode details
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s"
)
# Suppress noisy ultralytics internal loggers
logging.getLogger("ultralytics").setLevel(logging.WARNING)
logger = logging.getLogger("visionmate")

@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup and shutdown events."""
    logger.info("Initializing VisionMate Backend services...")
    # Pre-warm AI model singletons
    try:
        yolo = YOLOService.get_instance()
        logger.info(f"YOLO detector ready with model: {yolo.model.names}")
    except Exception as e:
        logger.error(f"Failed to pre-warm YOLO: {e}")

    try:
        ocr = OCRService.get_instance()
        logger.info("EasyOCR engine initialized.")
    except Exception as e:
        logger.error(f"Failed to pre-warm EasyOCR: {e}")

    try:
        gemini = GeminiService.get_instance()
        if gemini.is_configured():
            logger.info("Gemini Vision AI client ready.")
        else:
            logger.warning("Gemini Vision AI requires an API key (GEMINI_API_KEY).")
    except Exception as e:
        logger.error(f"Failed to initialize Gemini: {e}")

    logger.info(f"VisionMate Backend running on port {PORT}")
    yield
    logger.info("VisionMate Backend shutting down.")

app = FastAPI(
    title="VisionMate API",
    description="AI-Powered Visual and Voice Assistant Backend for Visually Impaired Users",
    version="1.0.0",
    lifespan=lifespan
)

# CORS Middleware specifically configured for frontend port 5174
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount API Routers
app.include_router(detection.router)
app.include_router(scene.router)
app.include_router(ocr.router)
app.include_router(vqa.router)
app.include_router(voice.router)
app.include_router(health.router)

@app.get("/")
async def root():
    return {
        "name": "VisionMate API",
        "description": "AI-Powered Visual and Voice Assistant Backend",
        "version": "1.0.0",
        "docs_url": "/docs",
        "health_url": "/api/health",
        "port": PORT
    }

