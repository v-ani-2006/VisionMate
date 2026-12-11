"""
Quick live test: sends a tiny image to gemini-3.8-flash to confirm it works.
Run with: python test_gemini_live.py
"""
import sys, os
sys.path.insert(0, r'd:\Projects\VisionMate\backend')
from dotenv import load_dotenv
from pathlib import Path
load_dotenv(Path(r'd:\Projects\VisionMate\backend\.env'))

import numpy as np
from PIL import Image
from app.services.gemini_service import GeminiService

# Create a tiny synthetic test image (blue rectangle)
img_array = np.zeros((100, 100, 3), dtype=np.uint8)
img_array[:, :, 2] = 200  # blue
pil_img = Image.fromarray(img_array)

print("Testing GeminiService.describe_scene() with synthetic blue image...")
svc = GeminiService.get_instance()
print(f"Configured: {svc.is_configured()}")

result = svc.describe_scene(pil_img)
print(f"\nResult: {result}")
if result.get('success'):
    print(f"\n✅ SUCCESS — model responded:\n{result['description']}")
else:
    print(f"\n❌ FAILED: {result.get('error')}")
