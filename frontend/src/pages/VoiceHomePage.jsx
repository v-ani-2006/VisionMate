import React, { useRef, useEffect } from 'react';
import { useSpeechContext } from '../App';
import { useCamera } from '../hooks/useCamera';
import { useVoiceAssistant } from '../hooks/useVoiceAssistant';
import MicrophoneVisualizer from '../components/MicrophoneVisualizer';

export default function VoiceHomePage() {
  const { speak, stop, isSpeaking, repeat } = useSpeechContext();
  const camera = useCamera();
  const { videoRef, isActive, startCamera, stopCamera, captureFrame } = camera;

  const assistant = useVoiceAssistant({
    videoRef,
    captureFrame,
    startCamera,
    stopCamera,
    isActive,
    speak,
    stop,
    isSpeaking,
    repeat,
  });

  const {
    isListening,
    isProcessing,
    isDetecting,
    lastCommand,
    lastResponse,
    statusMessage,
    error,
    isSupported,
    detections,
    toggleListening,
    stopDetection,
  } = assistant;

  const responseRef = useRef(null);

  // Scroll response into view when updated
  useEffect(() => {
    if (lastResponse && responseRef.current) {
      responseRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [lastResponse]);

  // Mic visualizer state
  const micState = (() => {
    if (!isSupported || camera.error || error) return 'error';
    if (isDetecting)  return 'detecting';
    if (isProcessing) return 'processing';
    if (isListening)  return 'listening';
    return 'idle';
  })();

  return (
    <div className="voice-home">

      {/* Hidden camera stream video element — stays mounted, never duplicated */}
      <video
        ref={videoRef}
        autoPlay playsInline muted
        aria-hidden="true"
        style={{ position: 'fixed', top: -9999, left: -9999, width: 1, height: 1 }}
      />

      {/* ── CENTRAL VOICE INTERFACE ───────────────────────────────────── */}
      <section className="voice-hero" aria-label="VisionMate Voice Assistant">
        <div className="voice-hero-inner">

          <div className="voice-brand" aria-hidden="true">
            <span className="voice-brand-icon">👁</span>
            <span className="voice-brand-name">VisionMate</span>
          </div>
          <p className="voice-tagline">AI Visual & Voice Assistant for Visually Impaired Users</p>

          {/* Large prominent microphone */}
          <div className="voice-mic-area">
            <MicrophoneVisualizer
              state={micState}
              onClick={toggleListening}
              size={144}
            />
            <p className="voice-mic-hint" aria-live="polite" role="status">
              {!isSupported
                ? '⚠️ Speech recognition not supported — please use Chrome or Edge'
                : isListening  ? '🎙 Listening… speak your command now'
                : isProcessing ? '⏳ Processing your command…'
                : isDetecting  ? '🎯 Object detection active'
                :                '👆 Tap microphone or press Space to activate'}
            </p>
            <p className="voice-status-msg" aria-live="polite">
              {statusMessage}
            </p>
          </div>

          <p className="voice-kb-hint">
            ⌨️ Press <kbd>Space</kbd> to activate/deactivate mic &nbsp;|&nbsp; <kbd>Esc</kbd> to stop speech
          </p>
        </div>
      </section>

      {/* ── LIVE FEEDBACK & RESULTS ──────────────────────────────────── */}
      <section className="voice-feedback" aria-label="Assistant feedback and responses">

        {(error || camera.error) && (
          <div className="voice-alert voice-alert-error" role="alert" aria-live="assertive">
            <span aria-hidden="true">⚠️</span> {error || camera.error}
          </div>
        )}

        {lastCommand && (
          <div className="voice-heard" aria-live="polite">
            <span className="voice-label">🎤 You said</span>
            <p className="voice-heard-text">"{lastCommand}"</p>
          </div>
        )}

        {lastResponse && (
          <div
            ref={responseRef}
            className="voice-response"
            aria-live="polite"
            aria-label={`VisionMate response: ${lastResponse}`}
          >
            <div className="voice-response-header">
              <span className="voice-label">🔊 VisionMate</span>
              <button
                className="voice-repeat-btn"
                onClick={() => speak(lastResponse, { force: true })}
                aria-label="Repeat last response"
              >
                🔁 Repeat
              </button>
            </div>
            <p className="voice-response-text">{lastResponse}</p>
          </div>
        )}

        {isDetecting && (
          <div className="voice-detections" aria-live="polite" aria-label="Live detected objects">
            <div className="voice-detection-header">
              <span className="voice-label">🎯 Detected Objects</span>
              <span className="voice-det-count badge badge-green">{detections.length} found</span>
              <button
                className="voice-chip voice-chip-danger"
                onClick={() => stopDetection(false)}
                aria-label="Stop object detection"
              >
                ⏹ Stop Detection
              </button>
            </div>
            <div className="voice-detection-chips">
              {detections.length === 0 ? (
                <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
                  Scanning for objects…
                </span>
              ) : detections.map((d, i) => (
                <span key={i} className="detection-chip">
                  {d.label} <span className="conf">{Math.round(d.confidence * 100)}%</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {isActive && !isDetecting && (
          <div className="voice-camera-preview">
            <div className="voice-camera-header">
              <span className="voice-label">📷 Camera Active</span>
              <button className="voice-chip" onClick={stopCamera} aria-label="Turn camera off">
                Turn Camera Off
              </button>
            </div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>
              Camera is ready for voice requests ("describe surroundings", "read this text").
            </p>
          </div>
        )}
      </section>

    </div>
  );
}
