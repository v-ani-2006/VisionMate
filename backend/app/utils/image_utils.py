import base64
import cv2
import numpy as np
from PIL import Image
import io

def decode_base64_image(base64_str: str) -> np.ndarray:
    """
    Decodes a base64 string (data URI or raw base64) into an OpenCV BGR image (numpy array).
    """
    if not base64_str:
        raise ValueError("Empty image data provided")
    
    # Strip data URI header if present (e.g. data:image/jpeg;base64,...)
    if "," in base64_str:
        base64_str = base64_str.split(",", 1)[1]
    
    img_bytes = base64.b64decode(base64_str)
    nparr = np.frombuffer(img_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Failed to decode image buffer into valid OpenCV format")
    return img

def encode_image_to_base64(img: np.ndarray, format: str = ".jpg") -> str:
    """
    Encodes an OpenCV image to base64 JPEG data string.
    """
    success, buffer = cv2.imencode(format, img)
    if not success:
        raise ValueError("Failed to encode image to base64")
    return base64.b64encode(buffer).decode("utf-8")

def numpy_to_pil(img_bgr: np.ndarray) -> Image.Image:
    """
    Converts an OpenCV BGR numpy array to a PIL RGB image for Gemini.
    """
    img_rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB)
    return Image.fromarray(img_rgb)

def bytes_to_numpy(image_bytes: bytes) -> np.ndarray:
    """
    Converts raw image bytes (e.g. from file upload) to an OpenCV BGR numpy array.
    """
    nparr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Failed to decode uploaded file into valid image")
    return img

