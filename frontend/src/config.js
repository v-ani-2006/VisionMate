// VisionMate Frontend Configuration
// Ports locked per user specification: frontend 5174, backend 8001

export const BACKEND_PORT = 8001;
export const FRONTEND_PORT = 5174;

export const API_BASE_URL = `http://localhost:${BACKEND_PORT}`;
export const WS_BASE_URL = `ws://localhost:${BACKEND_PORT}`;

export const ENDPOINTS = {
  health:         `${API_BASE_URL}/api/health`,
  settings:       `${API_BASE_URL}/api/settings`,
  detect:         `${API_BASE_URL}/api/detect`,
  detectUpload:   `${API_BASE_URL}/api/detect/upload`,
  detectReset:    `${API_BASE_URL}/api/detect/reset`,
  detectWS:       `${WS_BASE_URL}/api/detect/ws`,
  sceneDescribe:  `${API_BASE_URL}/api/scene-describe`,
  sceneUpload:    `${API_BASE_URL}/api/scene-describe/upload`,
  ocr:            `${API_BASE_URL}/api/ocr`,
  ocrUpload:      `${API_BASE_URL}/api/ocr/upload`,
  vqa:            `${API_BASE_URL}/api/vqa`,
  vqaUpload:      `${API_BASE_URL}/api/vqa/upload`,
  voiceIntent:    `${API_BASE_URL}/api/voice/intent`,
};

