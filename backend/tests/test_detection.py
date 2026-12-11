import pytest
import numpy as np
import cv2
from app.services.yolo_service import YOLOService
from app.services.audio_helper import format_detected_objects_announcement

def test_yolo_singleton_and_model_loading():
    service = YOLOService.get_instance()
    assert service is not None
    assert service.model is not None
    # Verify class names exist in model
    assert len(service.model.names) > 0
    assert 0 in service.model.names # 'person' class in COCO

def test_yolo_inference_on_synthetic_image():
    service = YOLOService.get_instance()
    # Create a 640x480 test image
    img = np.zeros((480, 640, 3), dtype=np.uint8)
    cv2.rectangle(img, (100, 100), (300, 300), (255, 255, 255), -1)
    
    result = service.detect(img, confidence=0.25)
    assert "detections" in result
    assert "inference_time_ms" in result
    assert "announcement" in result
    assert "should_speak" in result
    assert isinstance(result["detections"], list)
    assert result["image_dimensions"] == {"width": 640, "height": 480}

def test_announcement_debouncing():
    service = YOLOService.get_instance()
    service.reset_announcement_state()
    
    # First detection on blank image: detects nothing
    img = np.zeros((300, 300, 3), dtype=np.uint8)
    res1 = service.detect(img)
    # The set of objects is empty, first time should_speak is True because previous state was uninitialized
    assert res1["total_objects"] == 0

    # Repeat detection on same empty image immediately: should NOT speak again
    res2 = service.detect(img)
    assert res2["should_speak"] is False

def test_audio_helper_formatting():
    # Test formatting with various combinations
    empty_res = format_detected_objects_announcement([])
    assert "do not see any objects" in empty_res

    single = format_detected_objects_announcement([{"label": "chair"}])
    assert single == "I see a chair."

    vowel = format_detected_objects_announcement([{"label": "apple"}])
    assert vowel == "I see an apple."

    multi = format_detected_objects_announcement([
        {"label": "person"},
        {"label": "person"},
        {"label": "laptop"}
    ])
    assert "2 persons" in multi or "2 people" in multi or "laptop" in multi

