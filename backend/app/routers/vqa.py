import asyncio
import logging
from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from pydantic import BaseModel
from app.services.gemini_service import GeminiService
from app.utils.image_utils import decode_base64_image, numpy_to_pil, bytes_to_numpy

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/vqa", tags=["Visual Question Answering"])

class VQARequest(BaseModel):
    image: str  # Base64 encoded image
    question: str

@router.post("")
async def ask_visual_question(request: VQARequest):
    """
    Answers a natural language question grounded in the provided image using Gemini.
    google-genai generate_content() is synchronous — offloaded to executor
    so the FastAPI event loop is never blocked.
    """
    try:
        img_np = decode_base64_image(request.image)
        pil_img = numpy_to_pil(img_np)
        service = GeminiService.get_instance()

        logger.info(f"[VQA] Question: '{request.question}' — sending to Gemini in thread executor …")
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None, lambda: service.answer_question(pil_img, request.question)
        )
        logger.info(f"[VQA] Done — success={result.get('success')}")
        return result
    except Exception as e:
        logger.error(f"VQA error: {e}", exc_info=True)
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/upload")
async def ask_visual_question_upload(
    file: UploadFile = File(...),
    question: str = Form(...)
):
    """File upload version of Visual Question Answering (also offloaded to executor)."""
    try:
        content = await file.read()
        img_np = bytes_to_numpy(content)
        pil_img = numpy_to_pil(img_np)
        service = GeminiService.get_instance()

        logger.info(f"[VQA/upload] Question: '{question}' — sending to Gemini in thread executor …")
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None, lambda: service.answer_question(pil_img, question)
        )
        logger.info(f"[VQA/upload] Done — success={result.get('success')}")
        return result
    except Exception as e:
        logger.error(f"VQA upload error: {e}", exc_info=True)
        raise HTTPException(status_code=400, detail=str(e))

