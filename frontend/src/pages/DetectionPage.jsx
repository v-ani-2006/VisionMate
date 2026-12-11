import React, { useRef, useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { useSpeechContext } from '../App';
import { useCamera } from '../hooks/useCamera';
import { useVoiceCommand } from '../hooks/useVoiceCommand';
import { ENDPOINTS } from '../config';

// How often to send a frame (ms). Keep at 800ms on CPU to avoid overloading.
const DETECTION_INTERVAL_MS = 800;

export default function DetectionPage() {
  const { speak, stop } = useSpeechContext();
  const {
    videoRef,
    isActive,
    isLoading,
    error: camError,
    startCamera,
    stopCamera,
    captureFrame,
  } = useCamera();

  const canvasRef = useRef(null);
  const intervalRef = useRef(null);
  const wsRef = useRef(null);
  // Ref for detecting mode so interval callbacks always see fresh value
  const isDetectingRef = useRef(false);
  const useWSRef = useRef(true);

  const [isDetecting, setIsDetecting] = useState(false);
  const [detections, setDetections] = useState([]);
  const [stats, setStats] = useState(null);
  const [useWS, setUseWS] = useState(true);
  const [wsStatus, setWsStatus] = useState('disconnected');
  const [frameError, setFrameError] = useState(null);
  // Diagnostic counter
  const [framesSent, setFramesSent] = useState(0);
  const [framesReceived, setFramesReceived] = useState(0);
  const framesSentRef = useRef(0);
  const framesReceivedRef = useRef(0);

  // Voice commands
  const { isListening, transcript, error: voiceError, isSupported: voiceSupported, startListening, stopListening } = useVoiceCommand({
    onIntent: (intent) => {
      if (intent.action === 'STOP_SPEAKING') stop();
      else if (intent.action === 'REPEAT_LAST') speak(stats?.announcement || '', { force: true });
      else if (intent.action === 'DETECT_OBJECTS') {
        if (!isDetectingRef.current) handleStartDetection();
        speak('Starting object detection.');
      }
    }
  });

  /**
   * Draw bounding boxes on the canvas overlay.
   *
   * FIX: The canvas element's pixel dimensions are set to match the VIDEO's
   * actual pixel dimensions (videoWidth × videoHeight). CSS scales the canvas
   * visually to fill the container. YOLO coordinates are in image pixel space
   * which matches the canvas pixel space — so boxes align correctly.
   *
   * The key insight: set canvas.width/height = video's natural resolution,
   * then CSS width/height = 100% to scale it to the container. Coordinates
   * from YOLO (which ran on the same resolution image) map 1:1.
   */
  const drawDetections = useCallback((dets, imgW, imgH) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas) return;

    // Set canvas PIXEL dimensions to match the image YOLO processed
    // (which is the same as video's native resolution)
    const canvasW = imgW || (video ? video.videoWidth : 640) || 640;
    const canvasH = imgH || (video ? video.videoHeight : 480) || 480;

    if (canvas.width !== canvasW || canvas.height !== canvasH) {
      canvas.width = canvasW;
      canvas.height = canvasH;
    }

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvasW, canvasH);

    if (!dets || dets.length === 0) return;

    const colors = ['#3b82f6', '#22c55e', '#a855f7', '#f59e0b', '#ef4444', '#06b6d4'];

    dets.forEach((det, i) => {
      const color = colors[i % colors.length];
      // box coordinates are in image pixels (same space as canvas pixels)
      const { x1, y1, x2, y2 } = det.box;
      const bw = x2 - x1;
      const bh = y2 - y1;

      if (bw <= 0 || bh <= 0) return;

      // Box
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, canvasW / 320); // scale stroke with resolution
      ctx.strokeRect(x1, y1, bw, bh);

      // Label
      const label = `${det.label} ${Math.round(det.confidence * 100)}%`;
      const fontSize = Math.max(12, canvasW / 50);
      ctx.font = `bold ${fontSize}px Segoe UI, sans-serif`;
      const tw = ctx.measureText(label).width;
      const labelH = fontSize + 8;

      // Label background — clamp to top of canvas if box is at top
      const labelY = y1 >= labelH ? y1 - labelH : y1 + bh;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(x1, labelY, tw + 12, labelH);
      ctx.globalAlpha = 1.0;

      // Label text
      ctx.fillStyle = '#fff';
      ctx.fillText(label, x1 + 6, labelY + fontSize);
    });
  }, [videoRef]);

  /**
   * Process a detection result from backend (WebSocket or REST).
   */
  const handleDetectionResult = useCallback((data) => {
    if (!data) return;

    if (data.error) {
      console.error('[Detection] Backend error:', data.error);
      setFrameError(`Backend: ${data.error}`);
      return;
    }

    setFrameError(null);
    framesReceivedRef.current += 1;
    setFramesReceived(framesReceivedRef.current);

    const dets = data.detections || [];
    setDetections(dets);
    setStats(data);

    console.log(
      `[Detection] Frame ${framesReceivedRef.current}: ${dets.length} objects,`,
      `${data.inference_time_ms}ms,`,
      dets.map(d => `${d.label}(${Math.round(d.confidence * 100)}%)`).join(', ') || 'none'
    );

    if (data.image_dimensions) {
      drawDetections(dets, data.image_dimensions.width, data.image_dimensions.height);
    } else {
      drawDetections(dets, null, null);
    }

    if (data.should_speak && data.announcement) {
      speak(data.announcement);
    }
  }, [drawDetections, speak]);

  /**
   * Capture and send one frame via WebSocket.
   */
  const sendFrameWS = useCallback(() => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      console.warn('[WS] Not open, skipping frame. readyState:', ws?.readyState);
      return;
    }
    const frame = captureFrame(0.8);
    if (!frame) {
      console.warn('[WS] captureFrame returned null — video not ready yet');
      return;
    }
    framesSentRef.current += 1;
    setFramesSent(framesSentRef.current);
    ws.send(JSON.stringify({ image: frame }));
  }, [captureFrame]);

  /**
   * Capture and send one frame via REST (WebSocket fallback).
   */
  const sendFrameREST = useCallback(async () => {
    const frame = captureFrame(0.8);
    if (!frame) {
      console.warn('[REST] captureFrame returned null');
      return null;
    }
    framesSentRef.current += 1;
    setFramesSent(framesSentRef.current);
    try {
      const res = await axios.post(ENDPOINTS.detect, { image: frame });
      return res.data;
    } catch (err) {
      const msg = err.response?.data?.detail || err.message;
      console.error('[REST] Detection failed:', msg);
      setFrameError('Detection request failed: ' + msg);
      return null;
    }
  }, [captureFrame]);

  /**
   * Start detection — connect WebSocket and begin sending frames.
   * FIX: Wait for video to actually have dimensions before starting the interval.
   */
  const handleStartDetection = useCallback(async () => {
    // Start camera if not already active
    if (!isActive) {
      await startCamera();
    }

    // Wait for video to have real dimensions (up to 3 seconds)
    const video = videoRef.current;
    if (video) {
      let waited = 0;
      while ((!video.videoWidth || !video.videoHeight) && waited < 3000) {
        await new Promise(r => setTimeout(r, 100));
        waited += 100;
      }
      if (!video.videoWidth) {
        console.warn('[Detection] Video still has no dimensions after 3s — proceeding anyway');
      } else {
        console.log(`[Detection] Video ready: ${video.videoWidth}×${video.videoHeight}`);
      }
    }

    // Reset state
    setIsDetecting(true);
    isDetectingRef.current = true;
    setDetections([]);
    setFrameError(null);
    framesSentRef.current = 0;
    framesReceivedRef.current = 0;
    setFramesSent(0);
    setFramesReceived(0);

    // Reset backend announcement cache
    try { await axios.post(ENDPOINTS.detectReset); } catch (_) {}

    if (useWSRef.current) {
      setWsStatus('connecting');
      const ws = new WebSocket(ENDPOINTS.detectWS);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('[WS] Connected to detection WebSocket');
        setWsStatus('connected');
        // Clear any existing interval and start fresh
        clearInterval(intervalRef.current);
        intervalRef.current = setInterval(sendFrameWS, DETECTION_INTERVAL_MS);
      };

      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          handleDetectionResult(data);
        } catch (parseErr) {
          console.error('[WS] Failed to parse message:', parseErr, e.data?.slice(0, 100));
        }
      };

      ws.onerror = (e) => {
        console.error('[WS] WebSocket error — falling back to REST polling', e);
        setWsStatus('error (REST fallback)');
        useWSRef.current = false;
        setUseWS(false);
        clearInterval(intervalRef.current);
        intervalRef.current = setInterval(async () => {
          if (!isDetectingRef.current) return;
          const data = await sendFrameREST();
          if (data) handleDetectionResult(data);
        }, DETECTION_INTERVAL_MS * 2);
      };

      ws.onclose = (e) => {
        console.log('[WS] WebSocket closed. Code:', e.code, 'Reason:', e.reason);
        if (isDetectingRef.current) {
          setWsStatus('closed — retrying REST');
          clearInterval(intervalRef.current);
          intervalRef.current = setInterval(async () => {
            if (!isDetectingRef.current) return;
            const data = await sendFrameREST();
            if (data) handleDetectionResult(data);
          }, DETECTION_INTERVAL_MS * 2);
        } else {
          setWsStatus('disconnected');
        }
      };

    } else {
      // REST polling mode
      setWsStatus('REST mode');
      clearInterval(intervalRef.current);
      intervalRef.current = setInterval(async () => {
        if (!isDetectingRef.current) return;
        const data = await sendFrameREST();
        if (data) handleDetectionResult(data);
      }, DETECTION_INTERVAL_MS * 2);
    }

    speak('Object detection started.');
  }, [isActive, startCamera, videoRef, sendFrameWS, sendFrameREST, handleDetectionResult, speak]);

  const handleStopDetection = useCallback(() => {
    isDetectingRef.current = false;
    clearInterval(intervalRef.current);
    intervalRef.current = null;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setIsDetecting(false);
    setWsStatus('disconnected');
    // Clear canvas
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    speak('Object detection stopped.');
  }, [speak]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      isDetectingRef.current = false;
      clearInterval(intervalRef.current);
      if (wsRef.current) wsRef.current.close();
      stopCamera();
    };
  }, [stopCamera]);

  // Keep useWSRef in sync with state
  useEffect(() => { useWSRef.current = useWS; }, [useWS]);

  return (
    <div className="page-container">
      <section className="section">
        <h1>🎯 Live Object Detection</h1>
        <p>Real-time AI detection using YOLOv8. Objects are highlighted with bounding boxes and announced via speech.</p>
      </section>

      {/* Controls */}
      <section className="section">
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
          {!isDetecting ? (
            <button className="btn btn-success btn-lg" onClick={handleStartDetection}
              disabled={isLoading} aria-label="Start object detection">
              {isLoading ? <><span className="spinner" /> Starting…</> : '▶ Start Detection'}
            </button>
          ) : (
            <button className="btn btn-danger btn-lg" onClick={handleStopDetection}
              aria-label="Stop object detection">
              ⏹ Stop Detection
            </button>
          )}
          {!isDetecting && isActive && (
            <button className="btn btn-ghost" onClick={stopCamera} aria-label="Turn off camera">
              📷 Camera Off
            </button>
          )}
          {voiceSupported && (
            <button
              className={`btn ${isListening ? 'btn-danger' : 'btn-purple'}`}
              onClick={isListening ? stopListening : startListening}
              aria-label={isListening ? 'Stop listening' : 'Start voice command'}
            >
              {isListening ? '🔴 Listening…' : '🎤 Voice Command'}
            </button>
          )}
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
            <label htmlFor="ws-toggle" style={{ margin: 0, fontSize: '0.85rem' }}>WebSocket</label>
            <input id="ws-toggle" type="checkbox" checked={useWS}
              onChange={e => { setUseWS(e.target.checked); useWSRef.current = e.target.checked; }}
              aria-label="Toggle WebSocket mode" style={{ width: 16, height: 16, cursor: 'pointer' }} />
            {isDetecting && (
              <span className={`badge ${
                wsStatus === 'connected' ? 'badge-green' :
                wsStatus === 'connecting' ? 'badge-yellow' :
                wsStatus.startsWith('REST') ? 'badge-blue' : 'badge-red'
              }`}>
                {wsStatus}
              </span>
            )}
          </div>
        </div>

        {/* Error displays */}
        {camError && <div className="alert alert-error" style={{ marginTop: 12 }} role="alert"><span>🚫</span> {camError}</div>}
        {frameError && <div className="alert alert-warning" style={{ marginTop: 12 }} role="alert"><span>⚠️</span> {frameError}</div>}
        {voiceError && <div className="alert alert-warning" style={{ marginTop: 12 }} role="alert"><span>🎤</span> {voiceError}</div>}
        {transcript && <div className="alert alert-info" style={{ marginTop: 8 }} role="status"><span>🎤</span> Heard: "{transcript}"</div>}

        {/* Diagnostic counters (visible during detection) */}
        {isDetecting && (
          <div style={{ marginTop: 10, fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', gap: 16 }}>
            <span>📤 Frames sent: <strong style={{ color: 'var(--text-secondary)' }}>{framesSent}</strong></span>
            <span>📥 Responses received: <strong style={{ color: 'var(--text-secondary)' }}>{framesReceived}</strong></span>
            {stats && <span>⏱ Last inference: <strong style={{ color: 'var(--text-secondary)' }}>{stats.inference_time_ms}ms</strong></span>}
          </div>
        )}
      </section>

      {/* Camera + Canvas overlay */}
      <section className="section">
        <div className="grid-2">
          <div>
            <h2>Camera View</h2>
            {/* 
              Container is position:relative so canvas can overlay the video.
              Video: fills container via CSS.
              Canvas: position:absolute, same visual size, but pixel dimensions
              match the YOLO image resolution — so coordinates line up.
            */}
            <div style={{
              position: 'relative',
              width: '100%',
              aspectRatio: '4/3',
              background: '#000',
              borderRadius: 8,
              overflow: 'hidden',
            }}>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  position: 'absolute',
                  top: 0, left: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  display: 'block',
                }}
                aria-label="Live camera feed"
              />
              <canvas
                ref={canvasRef}
                style={{
                  position: 'absolute',
                  top: 0, left: 0,
                  width: '100%',   // CSS size fills container
                  height: '100%',  // Canvas pixels are set programmatically to match video res
                  pointerEvents: 'none',
                  display: 'block',
                }}
                aria-hidden="true"
              />
              {!isActive && (
                <div style={{
                  position: 'absolute', inset: 0,
                  display: 'flex', alignItems: 'center',
                  justifyContent: 'center', flexDirection: 'column',
                  gap: 12, color: 'var(--text-muted)',
                }}>
                  <span style={{ fontSize: '3rem' }}>📷</span>
                  <span>Camera not active</span>
                </div>
              )}
            </div>
          </div>

          {/* Detection results list */}
          <div>
            <h2>
              Detected Objects{' '}
              {detections.length > 0 && (
                <span className="badge badge-blue">{detections.length}</span>
              )}
            </h2>

            {detections.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', padding: '20px 0' }}>
                {isDetecting
                  ? <>Scanning for objects… <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /></>
                  : 'Start detection to see results.'}
              </div>
            ) : (
              <div>
                <div
                  style={{ marginBottom: 12, display: 'flex', flexWrap: 'wrap' }}
                  aria-live="polite"
                  aria-label="Detected objects list"
                >
                  {detections.map((d, i) => (
                    <span
                      key={i}
                      className="detection-chip"
                      title={`Box: (${Math.round(d.box.x1)},${Math.round(d.box.y1)}) → (${Math.round(d.box.x2)},${Math.round(d.box.y2)})`}
                    >
                      {d.label}{' '}
                      <span className="conf">{Math.round(d.confidence * 100)}%</span>
                    </span>
                  ))}
                </div>
                {stats?.announcement && (
                  <div className="alert alert-info" role="status" aria-live="polite">
                    🔊 {stats.announcement}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
