import os, sys
sys.path.insert(0, r'd:\Projects\VisionMate\backend')
from dotenv import load_dotenv
from pathlib import Path
load_dotenv(Path(r'd:\Projects\VisionMate\backend\.env'))

api_key = os.getenv('GEMINI_API_KEY', '').strip()
print(f"API key length: {len(api_key)}")

from google import genai
client = genai.Client(api_key=api_key)

print('\n=== All models accessible with your API key ===')
vision_models = []
for m in client.models.list():
    name = getattr(m, 'name', '')
    methods = getattr(m, 'supported_actions', None) or getattr(m, 'supported_generation_methods', [])
    print(f"  {name}  |  {methods}")
    if 'generateContent' in str(methods) and ('flash' in name or 'pro' in name or 'gemini' in name.lower()):
        vision_models.append(name)

print('\n=== Recommended vision-capable models ===')
for v in vision_models:
    print(' ', v)

