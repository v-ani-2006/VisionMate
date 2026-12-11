# VisionMate — AI-Powered Visual and Voice Assistant

> **Safety Notice:** VisionMate is an assistive aid only. It is not a certified navigation or obstacle-avoidance device and cannot guarantee physical safety.

## Overview

VisionMate is a full-stack AI web application that helps visually impaired users understand their surroundings through:

- **Real-time Object Detection** (YOLOv8 via Ultralytics)
- **AI Scene Description** (Google Gemini Vision)
- **OCR Text Reader** (EasyOCR)
- **Visual Question Answering** (Google Gemini Vision)
- **Voice Commands & Speech Synthesis** (Browser Web Speech API)

---

## Ports (Fixed — Do Not Change Without Notice)

| Service | Port |
|---|---|
| React Frontend (Vite) | **5174** |
| FastAPI Backend | **8001** |

These ports were chosen to avoid conflicts with existing services on this machine.

---

## Prerequisites

- **Python 3.10+** (tested on 3.13.1)
- **Node.js 18+** (tested on v24.14.1) + npm
- **Webcam** (for live features)
- **Google Gemini API Key** — free at [Google AI Studio](https://aistudio.google.com/)

---

## Setup

### 1. Backend

```bash
cd backend

# Copy and configure environment
copy .env.example .env
# Edit .env and add your GEMINI_API_KEY

# Install Python dependencies
pip install -r requirements.txt

# Start the backend on port 8001
python run.py
```

Backend will be available at: http://localhost:8001  
Swagger docs: http://localhost:8001/docs

### 2. Frontend

```bash
cd frontend

# Install dependencies (already done if following setup)
npm install

# Start development server on port 5174 (strictPort=true)
npm run dev
```

Frontend will be available at: http://localhost:5174

---

## Usage

1. **Open** http://localhost:5174 in Chrome or Edge (required for Speech API)
2. **Settings tab**: Enter your Gemini API key — this enables Scene Description and VQA
3. **Object Detection**: Click "Start Detection" → allow camera → objects are detected and announced
4. **Scene Description**: Start camera → "Describe Scene" → Gemini analyzes and speaks the description
5. **Text Reader**: Point camera at text → "Read Text" → EasyOCR extracts and reads aloud
6. **Ask VisionMate**: Capture frame → type or speak a question → Gemini answers

---

## Voice Commands

Say these phrases using the microphone button on any page:

| Phrase | Action |
|---|---|
| "Describe my surroundings" | AI scene description |
| "What objects can you see?" | Start object detection |
| "Read this text" | OCR on current frame |
| "What is in front of me?" | Scene description |
| "Stop speaking" | Stop text-to-speech |
| "Repeat that" | Re-read last announcement |
| Any question ("What color is...") | Visual Question Answering |

---

## Architecture

```
VisionMate/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI app, CORS, lifespan
│   │   ├── config.py        # Ports, keys, paths from .env
│   │   ├── routers/
│   │   │   ├── detection.py # POST /api/detect + WS /api/detect/ws
│   │   │   ├── scene.py     # POST /api/scene-describe
│   │   │   ├── ocr.py       # POST /api/ocr
│   │   │   ├── vqa.py       # POST /api/vqa
│   │   │   ├── voice.py     # POST /api/voice/intent
│   │   │   └── health.py    # GET /api/health, /api/settings
│   │   ├── services/
│   │   │   ├── yolo_service.py    # YOLOv8 singleton + announcement dedup
│   │   │   ├── ocr_service.py     # EasyOCR singleton
│   │   │   ├── gemini_service.py  # Google GenAI client
│   │   │   └── audio_helper.py    # Announcement formatting
│   │   └── utils/
│   │       └── image_utils.py     # Base64 ↔ OpenCV ↔ PIL conversions
│   ├── tests/               # pytest test suite (10 tests, all passing)
│   ├── run.py               # uvicorn entry point (port 8001)
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── App.jsx           # Router, global SpeechContext
    │   ├── config.js         # API URLs locked to ports 8001/5174
    │   ├── hooks/
    │   │   ├── useSpeech.js       # Web Speech Synthesis
    │   │   ├── useCamera.js       # getUserMedia webcam
    │   │   └── useVoiceCommand.js # SpeechRecognition + intent API
    │   └── pages/
    │       ├── HomePage.jsx
    │       ├── DetectionPage.jsx  # WS + REST fallback detection
    │       ├── ScenePage.jsx      # Gemini scene description
    │       ├── OCRPage.jsx        # EasyOCR text reader
    │       ├── VQAPage.jsx        # Visual question answering
    │       └── SettingsPage.jsx   # API key, speech rate, health
    └── vite.config.js        # port 5174 strictPort + proxy to 8001
```

**Data flow for real-time detection:**
1. Browser captures webcam frame → canvas.toDataURL → base64 JPEG
2. Sent over WebSocket to `ws://localhost:8001/api/detect/ws`
3. Backend decodes image → YOLO inference → returns detections JSON
4. Frontend draws bounding boxes on canvas overlay
5. If new objects detected, Web Speech API announces them

---

## Running Tests

```bash
# Backend tests (pytest)
cd backend
python -m pytest tests -v

# Results: 10 passed — YOLO, OCR, voice intents, API endpoints, CORS
```

Manual tests (require hardware):
- **Camera**: Start Detection page, click Start
- **Microphone**: Click voice button, say "describe my surroundings"
- **Speech output**: Click "Hear Welcome" on Home page

---

## Environment Variables (backend/.env)

```
PORT=8001
HOST=127.0.0.1
GEMINI_API_KEY=your_key_here
GEMINI_MODEL=gemini-2.5-flash
YOLO_MODEL_PATH=yolov8n.pt
CONFIDENCE_THRESHOLD=0.45
OCR_CONFIDENCE_THRESHOLD=0.30
```

---

## Technology Decisions

| Requirement | Technology | Reason |
|---|---|---|
| Object Detection | YOLOv8n (Ultralytics) | Best accuracy/speed balance on CPU |
| Scene/VQA | Google Gemini 2.5 Flash | Multimodal, free tier, official Python SDK |
| OCR | EasyOCR | Python-native, no external binary required |
| Backend | FastAPI + uvicorn | Async, WebSocket-native, auto-docs |
| Frontend | React + Vite | Fast HMR, easy component structure |
| Speech | Browser Web Speech API | No server needed, works offline, low latency |
| Real-time detection | WebSocket (REST fallback) | Lower latency than polling; REST fallback for compatibility |

