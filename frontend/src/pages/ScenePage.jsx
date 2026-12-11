import React, { useState, useCallback, useRef } from 'react';
import axios from 'axios';
import { useSpeechContext } from '../App';
import { useCamera } from '../hooks/useCamera';
import { useVoiceCommand } from '../hooks/useVoiceCommand';
import { ENDPOINTS } from '../config';

export default function ScenePage() {
  const { speak, stop } = useSpeechContext();
  const { videoRef, isActive, isLoading, error: camError, startCamera, stopCamera, captureFrame } = useCamera();
  const fileInputRef = useRef(null);

  const [result, setResult] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [previewSrc, setPreviewSrc] = useState(null);
  const [apiError, setApiError] = useState(null);

  const { isListening, transcript, error: voiceError, isSupported: voiceSupported, startListening, stopListening } = useVoiceCommand({
    onIntent: (intent) => {
      if (intent.action === 'STOP_SPEAKING') stop();
      else if (intent.action === 'REPEAT_LAST') {
        if (result?.announcement) speak(result.announcement, { force: true });
      } else if (intent.action === 'DESCRIBE_SCENE') handleDescribeFromCamera();
    }
  });

  const handleDescribeFromCamera = useCallback(async () => {
    if (!isActive) {
      await startCamera();
      return;
    }
    const frame = captureFrame(0.9);
    if (!frame) {
      setApiError('Could not capture a frame. Ensure the camera is active.');
      return;
    }
    setPreviewSrc(frame);
    setIsAnalyzing(true);
    setApiError(null);
    setResult(null);

    try {
      const res = await axios.post(ENDPOINTS.sceneDescribe, { image: frame });
      setResult(res.data);
      if (res.data.announcement) speak(res.data.announcement);
    } catch (err) {
      const msg = err.response?.data?.detail || err.message || 'Network error';
      setApiError(msg);
      speak('Sorry, scene description failed. ' + msg);
    } finally {
      setIsAnalyzing(false);
    }
  }, [isActive, startCamera, captureFrame, speak]);

  const handleFileUpload = useCallback(async (file) => {
    if (!file) return;
    setIsAnalyzing(true);
    setApiError(null);
    setResult(null);
    // Show preview
    const reader = new FileReader();
    reader.onload = e => setPreviewSrc(e.target.result);
    reader.readAsDataURL(file);

    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await axios.post(ENDPOINTS.sceneUpload, formData);
      setResult(res.data);
      if (res.data.announcement) speak(res.data.announcement);
    } catch (err) {
      const msg = err.response?.data?.detail || err.message;
      setApiError(msg);
      speak('Sorry, scene description failed. ' + msg);
    } finally {
      setIsAnalyzing(false);
    }
  }, [speak]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith('image/')) handleFileUpload(file);
  }, [handleFileUpload]);

  return (
    <div className="page-container">
      <section className="section">
        <h1>🌐 AI Scene Description</h1>
        <p>Gemini Vision AI analyzes your camera image and delivers an accessible spoken description of your surroundings.</p>
      </section>

      {/* Controls */}
      <section className="section">
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {!isActive ? (
            <button className="btn btn-primary btn-lg" onClick={startCamera} disabled={isLoading}
              aria-label="Start camera">
              {isLoading ? <><span className="spinner" />Starting…</> : '📷 Start Camera'}
            </button>
          ) : (
            <>
              <button className="btn btn-success btn-lg" onClick={handleDescribeFromCamera}
                disabled={isAnalyzing} aria-label="Describe scene with Gemini AI">
                {isAnalyzing ? <><span className="spinner" />Analyzing…</> : '🌐 Describe Scene'}
              </button>
              <button className="btn btn-ghost" onClick={stopCamera} aria-label="Turn off camera">📷 Camera Off</button>
            </>
          )}
          <button className="btn btn-ghost" onClick={() => fileInputRef.current?.click()} aria-label="Upload image file">
            📁 Upload Image
          </button>
          <input
            ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }}
            onChange={e => handleFileUpload(e.target.files[0])}
            aria-label="Choose image file"
          />
          {result?.announcement && (
            <button className="btn btn-ghost" onClick={() => speak(result.announcement, { force: true })}
              aria-label="Repeat description">🔁 Repeat</button>
          )}
          {voiceSupported && (
            <button className={`btn ${isListening ? 'btn-danger' : 'btn-purple'}`}
              onClick={isListening ? stopListening : startListening}
              aria-label={isListening ? 'Stop listening' : 'Voice command'}>
              {isListening ? '🔴 Listening…' : '🎤 Voice'}
            </button>
          )}
        </div>
        {camError && <div className="alert alert-error" style={{ marginTop: 12 }} role="alert"><span>🚫</span>{camError}</div>}
        {apiError && <div className="alert alert-error" style={{ marginTop: 12 }} role="alert"><span>⚠️</span>{apiError}</div>}
        {voiceError && <div className="alert alert-warning" style={{ marginTop: 12 }} role="alert"><span>🎤</span>{voiceError}</div>}
        {transcript && <div className="alert alert-info" style={{ marginTop: 8 }} role="status"><span>🎤</span>Heard: "{transcript}"</div>}
      </section>

      <section className="section">
        <div className="grid-2">
          {/* Camera / Preview */}
          <div>
            <h2>Camera View</h2>
            <div style={{ position: 'relative', background: '#000', borderRadius: 8, overflow: 'hidden', aspectRatio: '4/3' }}>
              <video ref={videoRef} autoPlay playsInline muted
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: isActive ? 'block' : 'none' }}
                aria-label="Live camera feed" />
              {previewSrc && !isActive && (
                <img src={previewSrc} alt="Captured scene for analysis" className="img-preview" />
              )}
              {!isActive && !previewSrc && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexDirection: 'column', gap: 12, color: 'var(--text-muted)', height: '100%', minHeight: 220 }}>
                  <span style={{ fontSize: '3rem' }}>📷</span>
                  <span>Camera not active</span>
                </div>
              )}
              {/* Upload dropzone when no camera */}
              {!isActive && (
                <div
                  className="dropzone"
                  style={{ position: 'absolute', inset: 0, opacity: previewSrc ? 0 : 1, transition: 'opacity 0.2s', borderRadius: 0 }}
                  onDragOver={e => e.preventDefault()}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button" tabIndex={0}
                  onKeyDown={e => e.key === 'Enter' && fileInputRef.current?.click()}
                  aria-label="Drag and drop an image or click to upload"
                >
                  <div style={{ fontSize: '2rem' }}>📁</div>
                  <div>Drag & drop or click to upload image</div>
                </div>
              )}
            </div>
          </div>

          {/* Description result */}
          <div>
            <h2>Scene Description</h2>
            {isAnalyzing && (
              <div className="alert alert-info" role="status" aria-live="polite">
                <span className="spinner" /> Gemini is analyzing the scene…
              </div>
            )}
            {result && !isAnalyzing && (
              <div>
                <div className={`alert ${result.success ? 'alert-success' : 'alert-error'}`}
                  role="status" aria-live="polite" style={{ marginBottom: 12 }}>
                  {result.success ? '✅ Analysis complete' : '❌ Analysis failed'}
                  {result.latency_ms && <span style={{ marginLeft: 8, fontSize: '0.8rem', opacity: 0.7 }}>({result.latency_ms}ms)</span>}
                </div>
                <div className="result-panel" aria-label="Scene description result" aria-live="polite">
                  {result.description || result.error || 'No description returned.'}
                </div>
              </div>
            )}
            {!result && !isAnalyzing && (
              <div style={{ color: 'var(--text-muted)', padding: '20px 0' }}>
                Start the camera and click "Describe Scene" or upload an image.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

