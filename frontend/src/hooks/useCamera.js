import { useRef, useState, useCallback } from 'react';

/**
 * useCamera — Manages webcam access, streaming, and frame capture.
 *
 * FIX: captureFrame now reads videoRef.current directly at call time
 * and checks video.readyState instead of the stale `isActive` React state.
 * This prevents the stale-closure bug where captureFrame always returned null
 * during the WebSocket detection interval.
 */
export function useCamera() {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  // Store isActive in a ref so captureFrame always reads the live value
  const isActiveRef = useRef(false);
  const [isActive, setIsActive] = useState(false);
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  const startCamera = useCallback(async () => {
    setError(null);
    setIsLoading(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user', // 'user' = front cam; works better on laptops
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      isActiveRef.current = true;
      setIsActive(true);
    } catch (err) {
      let message = 'Camera error: ' + err.message;
      if (err.name === 'NotAllowedError') {
        message = 'Camera permission denied. Please allow camera access in your browser settings.';
      } else if (err.name === 'NotFoundError') {
        message = 'No camera found. Please connect a webcam and try again.';
      } else if (err.name === 'NotReadableError') {
        message = 'Camera is in use by another application. Please close other apps using the camera.';
      }
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    isActiveRef.current = false;
    setIsActive(false);
    setError(null);
  }, []);

  /**
   * Captures the current video frame as a base64 JPEG string.
   * Uses ref-based readiness check (not stale React state) so it always works
   * inside setInterval/WebSocket callbacks.
   * Returns null if the video is not ready.
   */
  const captureFrame = useCallback((quality = 0.85) => {
    const video = videoRef.current;
    if (!video) {
      console.warn('[captureFrame] videoRef is null');
      return null;
    }
    // readyState 4 = HAVE_ENOUGH_DATA — video is streaming and frame data is available
    if (video.readyState < 2) {
      console.warn('[captureFrame] video not ready, readyState:', video.readyState);
      return null;
    }
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (!w || !h) {
      console.warn('[captureFrame] video dimensions not available yet:', w, h);
      return null;
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, w, h);
    const dataURL = canvas.toDataURL('image/jpeg', quality);
    if (dataURL === 'data:,') {
      console.warn('[captureFrame] canvas produced empty data URL');
      return null;
    }
    return dataURL;
  }, []); // No dependencies — reads refs directly, never stale

  return {
    videoRef,
    isActiveRef,
    isActive,
    isLoading,
    error,
    startCamera,
    stopCamera,
    captureFrame,
  };
}
