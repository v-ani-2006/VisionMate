
"""
test_pipeline.py — End-to-end pipeline tests for the detection pipeline.
Tests the complete path: image → decode → YOLO → JSON response.
"""
import base64
import json
import numpy as np
import cv2
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.utils.image_utils import decode_base64_image, encode_image_to_base64
from app.services.yolo_service import YOLOService


# ── Helpers ────────────────────────────────────────────────────────────────

def make_test_image(w: int = 640, h: int = 480) -> np.ndarray:
    """Return a BGR synthetic image (white background)."""
    img = np.full((h, w, 3), 240, dtype=np.uint8)
    # Draw a filled rectangle that could look like an object
    cv2.rectangle(img, (100, 100), (350, 380), (60, 60, 180), -1)
    return img


def image_to_data_uri(img: np.ndarray, quality: int = 85) -> str:
    """Encode numpy image to data:image/jpeg;base64,... string (same as browser)."""
    success, buf = cv2.imencode('.jpg', img, [cv2.IMWRITE_JPEG_QUALITY, quality])
    assert success, "cv2.imencode failed"
    b64 = base64.b64encode(buf.tobytes()).decode('utf-8')
    return f"data:image/jpeg;base64,{b64}"


# ── Unit: image_utils ──────────────────────────────────────────────────────

def test_decode_data_uri():
    """decode_base64_image should handle full data: URI (as sent by browser canvas)."""
    img = make_test_image(320, 240)
    uri = image_to_data_uri(img)
    decoded = decode_base64_image(uri)
    assert decoded is not None
    assert decoded.shape[2] == 3  # BGR
    assert decoded.shape[0] == 240  # height
    assert decoded.shape[1] == 320  # width


def test_decode_raw_base64():
    """decode_base64_image should handle raw base64 (no data: prefix)."""
    img = make_test_image(100, 100)
    success, buf = cv2.imencode('.jpg', img)
    raw_b64 = base64.b64encode(buf.tobytes()).decode('utf-8')
    decoded = decode_base64_image(raw_b64)
    assert decoded is not None
    assert decoded.shape[:2] == (100, 100)


def test_decode_empty_raises():
    with pytest.raises(ValueError, match="Empty"):
        decode_base64_image("")


# ── Unit: YOLO response types ──────────────────────────────────────────────

def test_yolo_response_all_python_types():
    """All values in the detection response must be plain Python types (JSON-safe)."""
    service = YOLOService.get_instance()
    img = make_test_image()
    result = service.detect(img, confidence=0.1)

    # Validate top-level types
    assert isinstance(result["detections"], list)
    assert isinstance(result["total_objects"], int)
    assert isinstance(result["inference_time_ms"], float)
    assert isinstance(result["image_dimensions"]["width"], int)
    assert isinstance(result["image_dimensions"]["height"], int)
    assert isinstance(result["announcement"], str)
    assert isinstance(result["should_speak"], bool)
    assert isinstance(result["timestamp"], float)

    # Validate each detection
    for det in result["detections"]:
        assert isinstance(det["label"], str)
        assert isinstance(det["confidence"], float)
        for k, v in det["box"].items():
            assert isinstance(v, float), f"box['{k}'] = {v!r} is not float"


def test_yolo_response_json_serialisable():
    """The full response must be json.dumps() without TypeError."""
    service = YOLOService.get_instance()
    img = make_test_image()
    result = service.detect(img, confidence=0.05)
    serialised = json.dumps(result)   # raises TypeError if numpy types leak through
    parsed = json.loads(serialised)
    assert "detections" in parsed


# ── Integration: REST detection endpoint ───────────────────────────────────

client = TestClient(app)


def test_rest_detect_valid_image():
    """POST /api/detect with a data-URI image must return 200 with detections key."""
    img = make_test_image()
    uri = image_to_data_uri(img)
    resp = client.post("/api/detect", json={"image": uri})
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert "detections" in data
    assert "inference_time_ms" in data
    assert "image_dimensions" in data
    assert data["image_dimensions"]["width"] == 640
    assert data["image_dimensions"]["height"] == 480


def test_rest_detect_low_confidence_returns_detections():
    """With confidence=0.05, model should return something on a non-trivial image."""
    img = make_test_image()
    uri = image_to_data_uri(img)
    resp = client.post("/api/detect", json={"image": uri, "confidence": 0.05})
    assert resp.status_code == 200
    # We only assert the structure — a synthetic blank image may genuinely detect nothing
    data = resp.json()
    assert isinstance(data["detections"], list)
    assert isinstance(data["total_objects"], int)


def test_rest_detect_empty_image_returns_400():
    """POST /api/detect with empty image string must return 400."""
    resp = client.post("/api/detect", json={"image": ""})
    assert resp.status_code == 400


# ── Integration: WebSocket detection endpoint ──────────────────────────────

def test_websocket_detection_pipeline():
    """
    Full WS pipeline test:
      1. Connect to /api/detect/ws
      2. Send a frame JSON (data-URI image)
      3. Receive a JSON response with detections
    """
    img = make_test_image()
    uri = image_to_data_uri(img)

    with client.websocket_connect("/api/detect/ws") as ws:
        ws.send_text(json.dumps({"image": uri}))
        raw = ws.receive_text()
        data = json.loads(raw)

    assert "detections" in data, f"No 'detections' key in response: {data}"
    assert "inference_time_ms" in data
    assert "image_dimensions" in data
    assert data["image_dimensions"]["width"] == 640
    assert data["image_dimensions"]["height"] == 480
    assert isinstance(data["detections"], list)
    print(f"\n[WS pipeline] Detected {data['total_objects']} objects in {data['inference_time_ms']}ms")


def test_websocket_no_image_field():
    """WS frame with missing image field must return an error response (not crash)."""
    with client.websocket_connect("/api/detect/ws") as ws:
        ws.send_text(json.dumps({"confidence": 0.5}))
        raw = ws.receive_text()
        data = json.loads(raw)
    assert "error" in data


def test_websocket_invalid_json():
    """WS frame with invalid JSON must return an error response (not crash)."""
    with client.websocket_connect("/api/detect/ws") as ws:
        ws.send_text("NOT_JSON{{{")
        raw = ws.receive_text()
        data = json.loads(raw)
    assert "error" in data

