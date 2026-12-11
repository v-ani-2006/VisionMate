import React, { useState, useCallback, useRef, useEffect } from 'react';
import axios from 'axios';
import { useSpeechContext } from '../App';
import { useCamera } from '../hooks/useCamera';
import { useVoiceCommand } from '../hooks/useVoiceCommand';
import { ENDPOINTS } from '../config';

export default function OCRPage() {
  const { speak, stop } = useSpeechContext();
  const { videoRef, isActive, isLoading, error: camError, startCamera, stopCamera, captureFrame } = useCamera();
  const fileInputRef = useRef(null);

  const [result, setResult] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [previewSrc, setPreviewSrc] = useState(null);
  const [apiError, setApiError] = useState(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const elapsedRef = useRef(null);

  // Start/stop elapsed-time counter while processing
  useEffect(() => {
    if (isProcessing) {
      setElapsedSec(0);
      elapsedRef.current = setInterval(() => setElapsedSec(s => s + 1), 1000);
    } else {
      clearInterval(elapsedRef.current);
    }
    return () => clearInterval(elapsedRef.current);
  }, [isProcessing]);

  const { isListening, transcript, error: voiceError, isSupported: voiceSupported, startListening, stopListening } = useVoiceCommand({
    onIntent: (intent) => {
      if (intent.action === 'STOP_SPEAKING') stop();
      else if (intent.action === 'REPEAT_LAST') {
        if (result?.announcement) speak(result.announcement, { force: true });
      } else if (intent.action === 'READ_TEXT') handleReadFromCamera();
    }
  });

  const handleReadFromCamera = useCallback(async () => {
    if (!isActive) { await startCamera(); return; }
    const frame = captureFrame(0.9);
    if (!frame) { setApiError('Could not capture a frame. Ensure camera is active.'); return; }
    setPreviewSrc(frame);
    setIsProcessing(true);
    setApiError(null);
    setResult(null);

    try {
      // 120s timeout — EasyOCR first inference on CPU can take 30-120s
      const res = await axios.post(ENDPOINTS.ocr, { image: frame }, { timeout: 120000 });
      setResult(res.data);
      speak(res.data.announcement);
    } catch (err) {
      const msg = err.code === 'ECONNABORTED'
        ? 'OCR timed out after 2 minutes. The model may still be loading — please try again.'
        : (err.response?.data?.detail || err.message);
      setApiError(msg);
      speak('OCR failed. ' + msg);
    } finally {
      setIsProcessing(false);
    }
  }, [isActive, startCamera, captureFrame, speak]);

  const handleFileUpload = useCallback(async (file) => {
    if (!file) return;
    setIsProcessing(true);
    setApiError(null);
    setResult(null);
    const reader = new FileReader();
    reader.onload = e => setPreviewSrc(e.target.result);
    reader.readAsDataURL(file);

    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await axios.post(ENDPOINTS.ocrUpload, formData, { timeout: 120000 });
      setResult(res.data);
      speak(res.data.announcement);
    } catch (err) {
      const msg = err.code === 'ECONNABORTED'
        ? 'OCR timed out — please try again.'
        : (err.response?.data?.detail || err.message);
      setApiError(msg);
      speak('OCR failed. ' + msg);
    } finally {
      setIsProcessing(false);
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
        <h1>📄 Text Reader (OCR)</h1>
        <p>Point your camera at any printed text — books, signs, labels, notices — and VisionMate will read it aloud for you.</p>
      </section>

      <section className="section">
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {!isActive ? (
            <button className="btn btn-primary btn-lg" onClick={startCamera} disabled={isLoading}
              aria-label="Start camera for text reading">
              {isLoading ? <><span className="spinner" />Starting…</> : '📷 Start Camera'}
            </button>
          ) : (
            <>
              <button className="btn btn-success btn-lg" onClick={handleReadFromCamera}
                disabled={isProcessing} aria-label="Capture and read text">
                {isProcessing ? <><span className="spinner" />Reading…</> : '📄 Read Text'}
              </button>
              <button className="btn btn-ghost" onClick={stopCamera}>📷 Camera Off</button>
            </>
          )}
          <button className="btn btn-ghost" onClick={() => fileInputRef.current?.click()}
            aria-label="Upload image to read text from">
            📁 Upload Image
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }}
            onChange={e => handleFileUpload(e.target.files[0])} />
          {result?.announcement && (
            <button className="btn btn-ghost" onClick={() => speak(result.announcement, { force: true })}
              aria-label="Repeat the read text">🔁 Read Aloud Again</button>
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
            <div style={{ position: 'relative', background: '#000', borderRadius: 8, overflow: 'hidden', aspectRatio: '4/3' }}
              onDragOver={e => e.preventDefault()} onDrop={handleDrop}>
              <video ref={videoRef} autoPlay playsInline muted
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: isActive ? 'block' : 'none' }}
                aria-label="Live camera feed" />
              {previewSrc && !isActive && (
                <img src={previewSrc} alt="Image for OCR" className="img-preview" />
              )}
              {!isActive && !previewSrc && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexDirection: 'column', gap: 12, color: 'var(--text-muted)', minHeight: 220 }}>
                  <span style={{ fontSize: '3rem' }}>📷</span>
                  <span>Start camera or drop an image here</span>
                </div>
              )}
            </div>

            {/* Detected text regions */}
            {result?.items?.length > 0 && (
              <div style={{ marginTop: 12 }}>
                <h3>Detected Text Regions ({result.items.length})</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {result.items.map((item, i) => (
                    <span key={i} className={`badge ${item.confidence >= 0.6 ? 'badge-green' : item.confidence >= 0.35 ? 'badge-yellow' : 'badge-red'}`}
                      title={`Confidence: ${Math.round(item.confidence * 100)}%`}>
                      {item.text} ({Math.round(item.confidence * 100)}%)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* OCR result */}
          <div>
            <h2>Extracted Text</h2>
            {isProcessing && (
              <div className="alert alert-info" role="status" aria-live="polite">
                <span className="spinner" />
                Reading text from image… {elapsedSec > 0 && `(${elapsedSec}s)`}
                {elapsedSec >= 5 && (
                  <span style={{ display: 'block', fontSize: '0.85em', marginTop: 4, opacity: 0.8 }}>
                    ⏳ First-time OCR may take 30–60 s while the model loads on CPU. Please wait.
                  </span>
                )}
              </div>
            )}
            {result && !isProcessing && (
              <div>
                <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                  {result.has_text
                    ? <span className="badge badge-green">✅ Text found</span>
                    : <span className="badge badge-red">❌ No text detected</span>
                  }
                  {result.average_confidence > 0 && (
                    <span className={`badge ${result.is_low_confidence ? 'badge-yellow' : 'badge-green'}`}>
                      Confidence: {Math.round(result.average_confidence * 100)}%
                    </span>
                  )}
                  {result.inference_time_ms && (
                    <span className="badge badge-blue">{result.inference_time_ms}ms</span>
                  )}
                </div>
                {result.is_low_confidence && (
                  <div className="alert alert-warning" style={{ marginBottom: 12 }} role="alert">
                    ⚠️ Low confidence — text may not be fully accurate. Try better lighting or move closer.
                  </div>
                )}
                <div className="result-panel" aria-label="Extracted text" aria-live="polite">
                  {result.full_text || '(No readable text found in image)'}
                </div>
              </div>
            )}
            {!result && !isProcessing && (
              <div style={{ color: 'var(--text-muted)', padding: '20px 0' }}>
                Start the camera and click "Read Text" or upload an image with printed text.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

