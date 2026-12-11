import logging
import re
from typing import Optional, Dict, Any
from fastapi import APIRouter
from pydantic import BaseModel

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/voice", tags=["Voice Commands"])

class VoiceIntentRequest(BaseModel):
    transcript: str

class VoiceIntentResponse(BaseModel):
    transcript: str
    action: str
    target_tab: Optional[str] = None
    parameters: Dict[str, Any] = {}
    confirmation: str

@router.post("/intent", response_model=VoiceIntentResponse)
async def parse_voice_intent(request: VoiceIntentRequest):
    """
    Parses a recognized voice transcript into actionable commands:
    - Describe surroundings
    - Detect objects
    - Read text
    - Stop speaking
    - Repeat last
    - General visual question answering
    """
    text = request.transcript.strip().lower()
    clean_text = re.sub(r"[^\w\s]", "", text)

    # 1. Stop Speaking
    if any(phrase in clean_text for phrase in [
        "stop speaking", "shut up", "be quiet", "silence", "stop talking", "mute", "pause speech"
    ]):
        return VoiceIntentResponse(
            transcript=request.transcript,
            action="STOP_SPEAKING",
            confirmation="Stopped speaking."
        )

    # 2. Stop Detection
    if any(phrase in clean_text for phrase in [
        "stop detection", "stop detecting", "stop object detection", "stop scanning", "stop scan"
    ]):
        return VoiceIntentResponse(
            transcript=request.transcript,
            action="STOP_DETECTION",
            target_tab="detect",
            confirmation="Stopping object detection."
        )

    # 3. Repeat Last
    if any(phrase in clean_text for phrase in [
        "repeat that", "repeat", "say that again", "what did you say", "one more time"
    ]):
        return VoiceIntentResponse(
            transcript=request.transcript,
            action="REPEAT_LAST",
            confirmation="Repeating last announcement."
        )

    # 4. Read Text / OCR
    if any(phrase in clean_text for phrase in [
        "read this text", "read text", "read this", "read that", "scan text", "read document", "what does it say", "ocr"
    ]):
        return VoiceIntentResponse(
            transcript=request.transcript,
            action="READ_TEXT",
            target_tab="ocr",
            confirmation="Reading text from the camera."
        )

    # 5. Detect Objects
    if any(phrase in clean_text for phrase in [
        "start object detection", "start detection", "what objects can you see", "what objects do you see",
        "detect objects", "what objects", "find objects", "look for objects", "scan objects",
        "scan for objects", "start scanning"
    ]):
        return VoiceIntentResponse(
            transcript=request.transcript,
            action="DETECT_OBJECTS",
            target_tab="detect",
            confirmation="Scanning for objects in front of you."
        )

    # 5. Describe Surroundings / Scene
    if any(phrase in clean_text for phrase in [
        "describe my surroundings", "describe surroundings", "describe the scene", "describe the room",
        "what is in front of me", "what is around me", "where am i", "tell me what you see"
    ]):
        return VoiceIntentResponse(
            transcript=request.transcript,
            action="DESCRIBE_SCENE",
            target_tab="scene",
            confirmation="Analyzing your surroundings with Gemini AI."
        )

    # 6. Questions -> Visual Question Answering
    question_starters = ["what", "where", "how many", "who", "which", "is there", "are there", "can you see"]
    if any(clean_text.startswith(q) for q in question_starters) or "?" in request.transcript:
        return VoiceIntentResponse(
            transcript=request.transcript,
            action="ASK_QUESTION",
            target_tab="vqa",
            parameters={"question": request.transcript},
            confirmation=f"Asking VisionMate: {request.transcript}"
        )

    # Default fallback
    return VoiceIntentResponse(
        transcript=request.transcript,
        action="UNKNOWN_COMMAND",
        confirmation="Command not recognized. You can say 'Describe surroundings', 'What objects do you see', 'Read this text', or ask a question."
    )

