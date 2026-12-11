import asyncio
import logging
from typing import Optional
from fastapi import APIRouter, UploadFile, File, HTTPException
from pydantic import BaseModel
from app.services.ocr_service import OCRService
from app.utils.image_utils import decode_base64_image, bytes_to_numpy

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/ocr", tags=["OCR Text Reader"])

class OCRRequest(BaseModel):
    image: str  # Base64 encoded image
    min_confidence: Optional[float] = None

@router.post("")
async def extract_text(request: OCRRequest):
    """
    Extracts printed text from camera snapshot or base64 image using EasyOCR.
    EasyOCR is CPU-bound and blocking — offloaded to a thread executor so the
    FastAPI event loop is never blocked.
    """
    try:
        img_np = decode_base64_image(request.image)
        service = OCRService.get_instance()
        kwargs = {}
        if request.min_confidence is not None:
            kwargs["min_confidence"] = request.min_confidence

        logger.info("[OCR] Starting EasyOCR inference in thread executor …")
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None, lambda: service.extract_text(img_np, **kwargs)
        )
        logger.info(f"[OCR] Done — has_text={result.get('has_text')}, items={len(result.get('items', []))}")
        return result
    except Exception as e:
        logger.error(f"OCR error: {e}", exc_info=True)
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/upload")
async def extract_text_upload(file: UploadFile = File(...)):
    """File upload version of OCR text extraction (also offloaded to executor)."""
    try:
        content = await file.read()
        img_np = bytes_to_numpy(content)
        service = OCRService.get_instance()

        logger.info("[OCR/upload] Starting EasyOCR inference in thread executor …")
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(
            None, lambda: service.extract_text(img_np)
        )
        logger.info(f"[OCR/upload] Done — has_text={result.get('has_text')}")
        return result
    except Exception as e:
        logger.error(f"OCR upload error: {e}", exc_info=True)
        raise HTTPException(status_code=400, detail=str(e))

