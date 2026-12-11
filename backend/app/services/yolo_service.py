import logging
import time
import json
from typing import List, Dict, Any, Optional, Set
import numpy as np
from ultralytics import YOLO
from app.config import YOLO_MODEL_PATH, CONFIDENCE_THRESHOLD
from app.services.audio_helper import format_detected_objects_announcement

logger = logging.getLogger(__name__)


def _safe_float(val) -> float:
    """Convert numpy scalar to plain Python float safely."""
    if hasattr(val, 'item'):
        return float(val.item())
    return float(val)


class YOLOService:
    _instance: Optional["YOLOService"] = None

    def __init__(self):
        logger.info(f"Loading YOLO model: {YOLO_MODEL_PATH}")
        self.model = YOLO(YOLO_MODEL_PATH)
        logger.info(f"YOLO model loaded. Classes: {len(self.model.names)}")
        self.last_announced_objects: Set[str] = set()
        self.last_announcement_time: float = 0.0
        self.min_announcement_interval: float = 5.0
        self._frame_count: int = 0

    @classmethod
    def get_instance(cls) -> "YOLOService":
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def detect(self, img: np.ndarray, confidence: float = CONFIDENCE_THRESHOLD) -> Dict[str, Any]:
        """
        Runs real YOLO inference on the input image.
        Returns bounding boxes (plain Python types), labels, confidence scores.
        """
        if img is None or img.size == 0:
            raise ValueError("Received empty image array")

        height, width = img.shape[:2]
        self._frame_count += 1
        fc = self._frame_count

        logger.debug(f"[Frame {fc}] Detecting on {width}×{height} image, conf={confidence}")
        start_time = time.time()

        results = self.model.predict(
            source=img,
            conf=confidence,
            verbose=False,
            device="cpu",
            imgsz=640,  # explicit input size
        )

        inference_time_ms = round((time.time() - start_time) * 1000, 1)
        detections: List[Dict[str, Any]] = []
        current_labels: List[str] = []

        if results and len(results) > 0:
            result = results[0]
            boxes = result.boxes
            if boxes is not None and len(boxes) > 0:
                for box in boxes:
                    # Extract as plain Python types — avoids JSON serialization errors
                    xyxy = box.xyxy[0]
                    x1 = round(_safe_float(xyxy[0]), 1)
                    y1 = round(_safe_float(xyxy[1]), 1)
                    x2 = round(_safe_float(xyxy[2]), 1)
                    y2 = round(_safe_float(xyxy[3]), 1)
                    conf_val = round(_safe_float(box.conf[0]), 3)
                    cls_id = int(_safe_float(box.cls[0]))
                    label = self.model.names.get(cls_id, f"object_{cls_id}")

                    current_labels.append(label)
                    detections.append({
                        "label": label,
                        "confidence": conf_val,
                        "box": {
                            "x1": x1,
                            "y1": y1,
                            "x2": x2,
                            "y2": y2,
                            "width": round(x2 - x1, 1),
                            "height": round(y2 - y1, 1),
                            "norm_x1": round(x1 / width, 4),
                            "norm_y1": round(y1 / height, 4),
                            "norm_x2": round(x2 / width, 4),
                            "norm_y2": round(y2 / height, 4),
                        }
                    })

        logger.info(
            f"[Frame {fc}] {len(detections)} objects in {inference_time_ms}ms: "
            + (", ".join(f"{d['label']}({round(d['confidence']*100)}%)" for d in detections) or "none")
        )

        # Announcement deduplication
        current_set = set(current_labels)
        current_time = time.time()
        should_announce = False

        if current_set != self.last_announced_objects:
            should_announce = True
            self.last_announced_objects = current_set
            self.last_announcement_time = current_time
        elif current_time - self.last_announcement_time >= self.min_announcement_interval and len(current_set) > 0:
            should_announce = True
            self.last_announcement_time = current_time

        spoken_text = format_detected_objects_announcement(detections)

        # Build response — all plain Python types for JSON serialisation
        response = {
            "detections": detections,
            "total_objects": len(detections),
            "inference_time_ms": inference_time_ms,
            "image_dimensions": {"width": int(width), "height": int(height)},
            "announcement": spoken_text,
            "should_speak": bool(should_announce),
            "timestamp": float(current_time),
            "frame_number": fc,
        }

        # Validate JSON serialisability before returning (catches numpy leftovers)
        try:
            json.dumps(response)
        except TypeError as je:
            logger.error(f"Response is not JSON-serialisable: {je}")
            # Return a safe minimal response so the pipeline does not break
            response["detections"] = []
            response["total_objects"] = 0

        return response

    def reset_announcement_state(self):
        self.last_announced_objects = set()
        self.last_announcement_time = 0.0
        self._frame_count = 0
        logger.info("Announcement state and frame counter reset.")
