import logging
import time
from typing import List, Dict, Any, Optional
import numpy as np
import easyocr
import cv2
from app.config import OCR_CONFIDENCE_THRESHOLD
from app.services.audio_helper import format_ocr_announcement

logger = logging.getLogger(__name__)

class OCRService:
    _instance: Optional["OCRService"] = None

    def __init__(self):
        logger.info("Initializing EasyOCR reader (English, CPU mode)...")
        # Initialize EasyOCR reader for English
        self.reader = easyocr.Reader(["en"], gpu=False)

    @classmethod
    def get_instance(cls) -> "OCRService":
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def extract_text(self, img: np.ndarray, min_confidence: float = OCR_CONFIDENCE_THRESHOLD) -> Dict[str, Any]:
        """
        Performs real OCR extraction on the input image using EasyOCR.
        Returns extracted lines, average confidence, bounding polygons, and spoken announcement.
        """
        start_time = time.time()
        height, width = img.shape[:2]

        # Preprocessing: convert to RGB (EasyOCR accepts numpy array in RGB or BGR)
        if len(img.shape) == 3:
            rgb_img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
        else:
            rgb_img = cv2.cvtColor(img, cv2.COLOR_GRAY2RGB)

        # Run EasyOCR readtext
        results = self.reader.readtext(rgb_img)
        inference_time_ms = round((time.time() - start_time) * 1000, 1)

        extracted_items: List[Dict[str, Any]] = []
        valid_texts: List[str] = []
        confidences: List[float] = []

        for bbox, text, conf in results:
            clean_text = text.strip()
            conf_val = float(conf)
            if not clean_text:
                continue

            # Convert bbox points [[x1, y1], [x2, y2], [x3, y3], [x4, y4]] to friendly format
            pts = [[int(pt[0]), int(pt[1])] for pt in bbox]
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            min_x, max_x = min(xs), max(xs)
            min_y, max_y = min(ys), max(ys)

            extracted_items.append({
                "text": clean_text,
                "confidence": round(conf_val, 3),
                "box": {
                    "x1": min_x,
                    "y1": min_y,
                    "x2": max_x,
                    "y2": max_y,
                    "width": max_x - min_x,
                    "height": max_y - min_y,
                    "norm_x1": round(min_x / width, 4),
                    "norm_y1": round(min_y / height, 4),
                    "norm_x2": round(max_x / width, 4),
                    "norm_y2": round(max_y / height, 4),
                },
                "polygon": pts
            })

            if conf_val >= min_confidence:
                valid_texts.append(clean_text)
                confidences.append(conf_val)

        # Combine detected text naturally
        full_text = " ".join(valid_texts)
        avg_confidence = round(sum(confidences) / len(confidences), 3) if confidences else 0.0
        spoken_text = format_ocr_announcement(full_text, avg_confidence)

        return {
            "full_text": full_text,
            "items": extracted_items,
            "total_items": len(extracted_items),
            "average_confidence": avg_confidence,
            "has_text": bool(full_text),
            "is_low_confidence": avg_confidence < 0.35 and bool(full_text),
            "inference_time_ms": inference_time_ms,
            "announcement": spoken_text
        }

