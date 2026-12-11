import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_voice_intents():
    # 1. Stop speaking
    r = client.post("/api/voice/intent", json={"transcript": "stop speaking"})
    assert r.status_code == 200
    assert r.json()["action"] == "STOP_SPEAKING"

    # 2. Stop detection (must not conflict with stop speaking or start detection)
    r = client.post("/api/voice/intent", json={"transcript": "stop detection"})
    assert r.status_code == 200
    assert r.json()["action"] == "STOP_DETECTION"

    r = client.post("/api/voice/intent", json={"transcript": "stop object detection"})
    assert r.status_code == 200
    assert r.json()["action"] == "STOP_DETECTION"

    # 3. Repeat
    r = client.post("/api/voice/intent", json={"transcript": "repeat that"})
    assert r.status_code == 200
    assert r.json()["action"] == "REPEAT_LAST"

    # 4. Read text
    r = client.post("/api/voice/intent", json={"transcript": "read this text please"})
    assert r.status_code == 200
    assert r.json()["action"] == "READ_TEXT"
    assert r.json()["target_tab"] == "ocr"

    # 5. Start detection / detect objects
    r = client.post("/api/voice/intent", json={"transcript": "start object detection"})
    assert r.status_code == 200
    assert r.json()["action"] == "DETECT_OBJECTS"
    assert r.json()["target_tab"] == "detect"

    r = client.post("/api/voice/intent", json={"transcript": "start detection"})
    assert r.status_code == 200
    assert r.json()["action"] == "DETECT_OBJECTS"

    r = client.post("/api/voice/intent", json={"transcript": "what objects can you see?"})
    assert r.status_code == 200
    assert r.json()["action"] == "DETECT_OBJECTS"
    assert r.json()["target_tab"] == "detect"

    # 6. Describe scene
    r = client.post("/api/voice/intent", json={"transcript": "describe my surroundings"})
    assert r.status_code == 200
    assert r.json()["action"] == "DESCRIBE_SCENE"
    assert r.json()["target_tab"] == "scene"

    # 7. Visual question
    r = client.post("/api/voice/intent", json={"transcript": "what color is the bottle on the table?"})
    assert r.status_code == 200
    assert r.json()["action"] == "ASK_QUESTION"
    assert r.json()["target_tab"] == "vqa"
    assert "bottle" in r.json()["parameters"]["question"]

    # 8. Unknown command
    r = client.post("/api/voice/intent", json={"transcript": "open the pod bay doors HAL"})
    assert r.status_code == 200
    assert r.json()["action"] == "UNKNOWN_COMMAND"
