import json
import logging
import asyncio
from typing import Optional
from fastapi import APIRouter, WebSocket, WebSocketDisconnect, UploadFile, File, HTTPException
from pydantic import BaseModel
from app.services.yolo_service import YOLOService
from app.utils.image_utils import decode_base64_image, bytes_to_numpy

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/detect", tags=["Detection"])


class DetectRequest(BaseModel):
    image: str          # Base64-encoded JPEG or data-URI
    confidence: Optional[float] = None


@router.post("")
async def detect_objects_rest(request: DetectRequest):
    """REST endpoint for single frame object detection."""
    try:
        img = decode_base64_image(request.image)
        service = YOLOService.get_instance()
        kwargs = {}
        if request.confidence is not None:
            kwargs["confidence"] = float(request.confidence)
        # Run blocking YOLO inference in a thread pool to avoid blocking the event loop
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, lambda: service.detect(img, **kwargs))
        return result
    except Exception as e:
        logger.error(f"Detection REST error: {e}", exc_info=True)
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/upload")
async def detect_objects_upload(file: UploadFile = File(...)):
    """REST endpoint for file-upload object detection."""
    try:
        content = await file.read()
        img = bytes_to_numpy(content)
        service = YOLOService.get_instance()
        loop = asyncio.get_event_loop()
        result = await loop.run_in_executor(None, lambda: service.detect(img))
        return result
    except Exception as e:
        logger.error(f"Detection upload error: {e}", exc_info=True)
        raise HTTPException(status_code=400, detail=str(e))


@router.post("/reset")
async def reset_detection_announcements():
    """Resets the announcement cache when stopping/starting detection."""
    service = YOLOService.get_instance()
    service.reset_announcement_state()
    return {"status": "reset", "message": "Announcement state cleared"}


@router.websocket("/ws")
async def detect_objects_websocket(websocket: WebSocket):
    """
    WebSocket endpoint for real-time object detection.

    Protocol:
      Client → Server: JSON  { "image": "<data:image/jpeg;base64,...>", "confidence": 0.45 }
      Server → Client: JSON  { "detections": [...], "total_objects": N, "inference_time_ms": T, ... }

    YOLO inference is offloaded to a thread-pool executor so it does not
    block the asyncio event loop (which would prevent WS messages from being
    sent/received while inference is running).
    """
    await websocket.accept()
    service = YOLOService.get_instance()
    loop = asyncio.get_event_loop()
    client_host = websocket.client.host if websocket.client else "unknown"
    logger.info(f"[WS] Client connected: {client_host}")

    try:
        while True:
            # Wait for the next frame from the client
            data_text = await websocket.receive_text()

            try:
                payload = json.loads(data_text)
            except json.JSONDecodeError as je:
                logger.warning(f"[WS] JSON decode error: {je}. Payload start: {data_text[:80]}")
                await websocket.send_text(json.dumps({"error": f"Invalid JSON: {je}"}))
                continue

            image_b64 = payload.get("image", "")
            conf = payload.get("confidence")

            if not image_b64:
                logger.warning("[WS] Frame received with no image field")
                await websocket.send_text(json.dumps({"error": "No image field in payload"}))
                continue

            logger.debug(f"[WS] Received frame, image length={len(image_b64)}")

            try:
                img = decode_base64_image(image_b64)
            except Exception as decode_err:
                logger.error(f"[WS] Image decode failed: {decode_err}")
                await websocket.send_text(json.dumps({"error": f"Image decode failed: {decode_err}"}))
                continue

            # Offload YOLO (CPU-bound) to thread pool — does not block event loop
            try:
                kwargs = {}
                if conf is not None:
                    kwargs["confidence"] = float(conf)
                result = await loop.run_in_executor(
                    None, lambda: service.detect(img, **kwargs)
                )
                await websocket.send_text(json.dumps(result))
            except Exception as infer_err:
                logger.error(f"[WS] YOLO inference failed: {infer_err}", exc_info=True)
                await websocket.send_text(json.dumps({"error": f"Inference failed: {infer_err}"}))

    except WebSocketDisconnect:
        logger.info(f"[WS] Client disconnected: {client_host}")
    except Exception as e:
        logger.error(f"[WS] Unexpected session error: {e}", exc_info=True)
