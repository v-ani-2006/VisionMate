import asyncio
import logging
from fastapi import APIRouter, UploadFile, File, HTTPException
from pydantic import BaseModel
from app.services.gemini_service import GeminiService
from app.utils.image_utils import decode_base64_image, numpy_to_pil, bytes_to_numpy

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/scene-describe", tags=["Scene Description"])

class SceneRequest(BaseModel):
    image: str  # Base64 encoded image

@router.post("")
async def describe_scene(request: SceneRequest):
    """
    Analyzes a webcam image using Gemini vision.
    google-genai generate_content() is synchronous — offloaded to executor
    so the FastAPI event loop is never blocked.
    """
    try:
        img_np = decode_base64_image(request.image)
        pil_img = numpy_to_pil(img_np)
        service = GeminiService.get_instance()

        logger.info("[Scene] Sending image to Gemini in thread executor …")
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None, lambda: service.describe_scene(pil_img)
        )
        logger.info(f"[Scene] Done — success={result.get('success')}")
        return result
    except Exception as e:
        logger.error(f"Scene description error: {e}", exc_info=True)
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/upload")
async def describe_scene_upload(file: UploadFile = File(...)):
    """File upload version of scene description (also offloaded to executor)."""
    try:
        content = await file.read()
        img_np = bytes_to_numpy(content)
        pil_img = numpy_to_pil(img_np)
        service = GeminiService.get_instance()

        logger.info("[Scene/upload] Sending image to Gemini in thread executor …")
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None, lambda: service.describe_scene(pil_img)
        )
        logger.info(f"[Scene/upload] Done — success={result.get('success')}")
        return result
    except Exception as e:
        logger.error(f"Scene description upload error: {e}", exc_info=True)
        raise HTTPException(status_code=400, detail=str(e))

