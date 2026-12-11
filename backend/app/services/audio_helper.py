from typing import List, Dict, Any, Tuple
from collections import Counter
import time

def format_detected_objects_announcement(detections: List[Dict[str, Any]]) -> str:
    """
    Creates an accessible, natural, concise spoken announcement for detected objects.
    e.g. "I see 2 people, a laptop, and a chair in front of you."
    """
    if not detections:
        return "I do not see any objects in view."
    
    names = [d["label"] for d in detections]
    counts = Counter(names)
    
    items = []
    for name, count in counts.items():
        if count == 1:
            article = "an" if name[0].lower() in "aeiou" else "a"
            items.append(f"{article} {name}")
        else:
            plural = name + "s" if not name.endswith("s") else name + "es"
            items.append(f"{count} {plural}")
    
    if len(items) == 1:
        return f"I see {items[0]}."
    elif len(items) == 2:
        return f"I see {items[0]} and {items[1]}."
    else:
        return f"I see {', '.join(items[:-1])}, and {items[-1]}."

def format_ocr_announcement(text: str, confidence: float) -> str:
    """
    Creates an accessible spoken message for OCR text output.
    """
    clean = text.strip()
    if not clean:
        return "No readable text was detected in the image."
    
    if confidence < 0.35:
        return f"I detected some text with low confidence: {clean}"
    return f"The text reads: {clean}"

