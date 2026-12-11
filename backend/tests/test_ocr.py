import pytest
import numpy as np
import cv2
from app.services.ocr_service import OCRService
from app.services.audio_helper import format_ocr_announcement

def test_ocr_singleton_and_inference_on_text_image():
    service = OCRService.get_instance()
    assert service is not None
    assert service.reader is not None

    # Generate an image with clear high-contrast printed text: "VISIONMATE"
    img = np.full((150, 500, 3), 255, dtype=np.uint8) # White background
    cv2.putText(
        img,
        "VISIONMATE",
        (50, 90),
        cv2.FONT_HERSHEY_SIMPLEX,
        2.0,
        (0, 0, 0), # Black text
        4,
        cv2.LINE_AA
    )

    result = service.extract_text(img, min_confidence=0.2)
    assert "full_text" in result
    assert "items" in result
    assert "average_confidence" in result
    assert "announcement" in result
    assert result["has_text"] is True
    # The extracted text should recognize the text or part of it
    extracted = result["full_text"].upper()
    assert "VISION" in extracted or "MATE" in extracted or "VISIONMATE" in extracted

def test_ocr_blank_image():
    service = OCRService.get_instance()
    # Pure black image with no text
    img = np.zeros((100, 100, 3), dtype=np.uint8)
    result = service.extract_text(img)
    assert result["has_text"] is False
    assert result["full_text"] == ""
    assert "No readable text" in result["announcement"]

