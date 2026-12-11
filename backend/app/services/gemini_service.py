import logging
import os
import time
from typing import Dict, Any, Optional
from PIL import Image
from google import genai
from google.genai import types
from google.genai.errors import APIError
from app.config import GEMINI_API_KEY, GEMINI_MODEL

logger = logging.getLogger(__name__)

SCENE_DESCRIPTION_PROMPT = """You are VisionMate, an intelligent, empathetic visual assistant for visually impaired individuals.
Analyze this image and describe the scene clearly, concisely, and accurately.

Key guidelines:
1. Spatial orientation: Mention where key objects are located (e.g. "directly in front of you", "to your left", "on the table").
2. Navigational relevance: Highlight major objects, people, pathways, tables, chairs, open doors, or obstacles.
3. Clarity and honesty: Never hallucinate or invent details. If the image is blurry, too dark, or obstructed, clearly state that.
4. Keep the description natural, informative, and concise (2-4 sentences) so it can be comfortably spoken aloud via text-to-speech without overwhelming the listener.
"""

VQA_SYSTEM_PROMPT = """You are VisionMate, an AI assistant answering questions about an image for a visually impaired user.
Rules:
1. Answer the user's question directly, accurately, and grounded strictly in what is visible in the image.
2. If the question cannot be answered from the visual information (e.g. unseen objects, blurry area), politely and honestly state that the image does not clearly show that information.
3. Keep answers concise (1 to 3 sentences) and conversational for speech synthesis.
"""

class GeminiService:
    _instance: Optional["GeminiService"] = None

    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or GEMINI_API_KEY
        self.client: Optional[genai.Client] = None
        self._init_client()

    def _init_client(self):
        if self.api_key:
            try:
                self.client = genai.Client(api_key=self.api_key)
                logger.info("Google GenAI client initialized successfully.")
            except Exception as e:
                logger.error(f"Failed to initialize GenAI client: {e}")
                self.client = None
        else:
            self.client = None
            logger.warning("No GEMINI_API_KEY found; Gemini vision features require an API key.")

    @classmethod
    def get_instance(cls) -> "GeminiService":
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def update_api_key(self, new_key: str):
        """Updates the Gemini API key dynamically at runtime."""
        self.api_key = new_key.strip()
        self._init_client()

    def is_configured(self) -> bool:
        return self.client is not None and bool(self.api_key)

    # Ordered list of models to try (most capable → fallback).
    # Updated 2026-11-26: removed gemini-pro-latest which resolves to
    # the deprecated gemini-1.5-pro-latest on the server side.
    _MODEL_FALLBACK_CHAIN = [
        "gemini-2.5-flash",        # Latest stable flash model
        "gemini-2.0-flash",        # Proven reliable flash model
        "gemini-3.5-flash",        # Newer flash variant
        "gemini-3.8-flash",        # Newer flash variant
        "gemini-3.5-flash-lite",   # Lightweight fallback
    ]

    def _generate_with_fallback(self, contents) -> str:
        """
        Try the configured model first, then each fallback in order.
        Returns the response text, or raises the last exception if all fail.
        """
        preferred = GEMINI_MODEL
        # Build ordered list: preferred first, then rest of chain (skipping preferred if already in chain)
        chain = [preferred] + [m for m in self._MODEL_FALLBACK_CHAIN if m != preferred]

        last_err = None
        tried = []
        for model_name in chain:
            try:
                logger.info(f"[Gemini] Trying model: {model_name}")
                response = self.client.models.generate_content(
                    model=model_name,
                    contents=contents
                )
                logger.info(f"[Gemini] Success with model: {model_name}")
                return response.text.strip() if response and response.text else ""
            except Exception as e:
                logger.warning(f"[Gemini] Model {model_name} failed: {e}")
                tried.append(model_name)
                last_err = e

        # All models exhausted — raise with context
        logger.error(f"[Gemini] All models failed. Tried: {tried}")
        raise last_err  # All models exhausted

    def describe_scene(self, pil_image: Image.Image) -> Dict[str, Any]:
        """
        Sends the captured image to Gemini for scene description.
        """
        if not self.is_configured():
            return {
                "success": False,
                "error": "Gemini API key is not configured. Please add your GEMINI_API_KEY in Settings or .env file.",
                "announcement": "Gemini API key is not configured. Please enter your API key in the Settings tab to enable AI scene descriptions.",
                "description": ""
            }

        start_time = time.time()
        try:
            description_text = self._generate_with_fallback([pil_image, SCENE_DESCRIPTION_PROMPT])
            if not description_text:
                description_text = "Unable to generate a description for this image."

            elapsed_ms = round((time.time() - start_time) * 1000, 1)
            return {
                "success": True,
                "description": description_text,
                "announcement": description_text,
                "latency_ms": elapsed_ms
            }

        except APIError as e:
            logger.error(f"Gemini API error during scene description: {e}")
            msg = f"Gemini API error: {e.message if hasattr(e, 'message') else str(e)}"
            return {
                "success": False,
                "error": msg,
                "announcement": "Sorry, an error occurred with the Gemini AI service. Please check your network connection or API quota.",
                "description": ""
            }
        except Exception as e:
            logger.error(f"Unexpected error in Gemini scene description: {e}")
            return {
                "success": False,
                "error": str(e),
                "announcement": "Sorry, an unexpected error occurred while analyzing the scene.",
                "description": ""
            }

    def answer_question(self, pil_image: Image.Image, question: str) -> Dict[str, Any]:
        """
        Visual Question Answering (VQA) using Gemini.
        """
        if not self.is_configured():
            return {
                "success": False,
                "error": "Gemini API key is not configured. Please set your GEMINI_API_KEY in Settings or .env.",
                "announcement": "Gemini API key is not configured. Please enter your API key in Settings.",
                "answer": ""
            }

        clean_question = question.strip()
        if not clean_question:
            return {
                "success": False,
                "error": "No question provided.",
                "announcement": "Please ask a question about what the camera sees.",
                "answer": ""
            }

        start_time = time.time()
        prompt = f"{VQA_SYSTEM_PROMPT}\nUser question: {clean_question}"

        try:
            answer_text = self._generate_with_fallback([pil_image, prompt])
            if not answer_text:
                answer_text = "I could not find an answer based on this image."

            elapsed_ms = round((time.time() - start_time) * 1000, 1)
            return {
                "success": True,
                "question": clean_question,
                "answer": answer_text,
                "announcement": answer_text,
                "latency_ms": elapsed_ms
            }

        except APIError as e:
            logger.error(f"Gemini API error during VQA: {e}")
            return {
                "success": False,
                "error": str(e),
                "announcement": "Sorry, an error occurred with the Gemini AI service while answering your question.",
                "answer": ""
            }
        except Exception as e:
            logger.error(f"Unexpected error in Gemini VQA: {e}")
            return {
                "success": False,
                "error": str(e),
                "announcement": "Sorry, an unexpected error occurred while processing your question.",
                "answer": ""
            }

