import uvicorn
import os
import sys
from pathlib import Path

# Add backend directory to sys.path so 'app' is importable
current_dir = Path(__file__).resolve().parent
if str(current_dir) not in sys.path:
    sys.path.insert(0, str(current_dir))

from app.config import PORT, HOST

if __name__ == "__main__":
    print(f"==================================================")
    print(f"  VisionMate Backend Server Starting...")
    print(f"  Strict Port: {PORT}")
    print(f"  Host: {HOST}")
    print(f"  Swagger Docs: http://{HOST}:{PORT}/docs")
    print(f"==================================================")
    
    # Run uvicorn strictly on the designated port 8001
    uvicorn.run(
        "app.main:app",
        host=HOST,
        port=PORT,
        reload=False,
        log_level="info"
    )

