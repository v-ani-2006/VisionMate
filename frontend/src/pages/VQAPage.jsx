import React, { useState, useCallback, useRef } from 'react';
import axios from 'axios';
import { useSpeechContext } from '../App';
import { useCamera } from '../hooks/useCamera';
import { useVoiceCommand } from '../hooks/useVoiceCommand';
import { ENDPOINTS } from '../config';

const EXAMPLE_QUESTIONS = [
  'What objects are on the table?',
  'What color is the bottle?',
  'Is there a laptop in this image?',
  'Describe the room.',
  'What does the sign say?',
  'How many people are visible?',
  'What is in front of me?',
];

export default function VQAPage() {
  const { speak, stop } = useSpeechContext();
  const { videoRef, isActive, isLoading, error: camError, startCamera, stopCamera, captureFrame } = useCamera();
  const fileInputRef = useRef(null);

  const [question, setQuestion] = useState('');
  const [result, setResult] = useState(null);
  const [isAsking, setIsAsking] = useState(false);
  const [previewSrc, setPreviewSrc] = useState(null);
  const [capturedFrame, setCapturedFrame] = useState(null);
  const [apiError, setApiError] = useState(null);

  // Voice for asking a question
  const { isListening, transcript, error: voiceError, isSupported: voiceSupported, startListening, stopListening } = useVoiceCommand({
    onIntent: (intent) => {
      if (intent.action === 'STOP_SPEAKING') stop();
      else if (intent.action === 'REPEAT_LAST') {
        if (result?.announcement) speak(result.announcement, { force: true });
      } else if (intent.action === 'ASK_QUESTION') {
        setQuestion(intent.parameters.question || '');
      } else if (intent.action === 'DESCRIBE_SCENE') {
        setQuestion('Describe what you see in this image.');
      }
    }
  });

  // Whenever a new transcript comes in, put it in the question box
  React.useEffect(() => {
    if (transcript && transcript.trim()) setQuestion(transcript);
  }, [transcript]);

  const handleCapture = useCallback(async () => {
    if (!isActive) { await startCamera(); return; }
    const frame = captureFrame(0.9);
    if (!frame) return;
    setCapturedFrame(frame);
    setPreviewSrc(frame);
    speak('Image captured. Now type or speak your question.');
  }, [isActive, startCamera, captureFrame, speak]);

  const handleAsk = useCallback(async () => {
    const q = question.trim();
    if (!q) { speak('Please enter or speak a question first.'); return; }
    if (!capturedFrame) { speak('Please capture a camera frame or upload an image first.'); return; }
    setIsAsking(true);
    setApiError(null);
    setResult(null);

    try {
      const res = await axios.post(ENDPOINTS.vqa, { image: capturedFrame, question: q });
      setResult(res.data);
      if (res.data.announcement) speak(res.data.announcement);
    } catch (err) {
      const msg = err.response?.data?.detail || err.message;
      setApiError(msg);
      speak('Sorry, visual question answering failed. ' + msg);
    } finally {
      setIsAsking(false);
    }
  }, [question, capturedFrame, speak]);

  const handleFileUpload = useCallback(async (file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      setPreviewSrc(e.target.result);
      setCapturedFrame(e.target.result);
    };
    reader.readAsDataURL(file);
  }, []);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleAsk();
    }
  }, [handleAsk]);

  return (
    <div className="page-container">
      <section className="section">
        <h1>💬 Ask VisionMate</h1>
        <p>Ask any natural language question about what the camera sees. Powered by Gemini Vision AI.</p>
      </section>

      {/* Controls row */}
      <section className="section">
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          {!isActive ? (
            <button className="btn btn-primary" onClick={startCamera} disabled={isLoading}
              aria-label="Start camera">
              {isLoading ? <><span className="spinner" />Starting…</> : '📷 Start Camera'}
            </button>
          ) : (
            <>
              <button className="btn btn-success" onClick={handleCapture}
                aria-label="Capture frame to ask about">
                📸 Capture Frame
              </button>
              <button className="btn btn-ghost" onClick={stopCamera}>📷 Camera Off</button>
            </>
          )}
          <button className="btn btn-ghost" onClick={() => fileInputRef.current?.click()}
            aria-label="Upload image to ask about">
            📁 Upload Image
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" style={{ display: 'none' }}
            onChange={e => handleFileUpload(e.target.files[0])} />
        </div>
        {camError && <div className="alert alert-error" style={{ marginTop: 12 }} role="alert"><span>🚫</span>{camError}</div>}
        {apiError && <div className="alert alert-error" style={{ marginTop: 12 }} role="alert"><span>⚠️</span>{apiError}</div>}
      </section>

      <section className="section">
        <div className="grid-2">
          {/* Camera / Image preview */}
          <div>
            <h2>Camera / Image</h2>
            <div style={{ position: 'relative', background: '#000', borderRadius: 8, overflow: 'hidden', aspectRatio: '4/3' }}>
              <video ref={videoRef} autoPlay playsInline muted
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: isActive ? 'block' : 'none' }}
                aria-label="Live camera feed" />
              {previewSrc && !isActive && (
                <img src={previewSrc} alt="Captured image for question answering" className="img-preview"
                  style={{ width: '100%', height: '100%', objectFit: 'contain', position: 'absolute', top: 0, left: 0 }} />
              )}
              {!isActive && !previewSrc && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center',
                  flexDirection: 'column', gap: 12, color: 'var(--text-muted)', minHeight: 220 }}>
                  <span style={{ fontSize: '3rem' }}>📷</span>
                  <span>Start camera or upload an image</span>
                </div>
              )}
            </div>
            {capturedFrame && (
              <div className="alert alert-success" style={{ marginTop: 10 }} role="status">
                ✅ Image ready — ask your question
              </div>
            )}
          </div>

          {/* Question & Answer */}
          <div>
            <h2>Ask a Question</h2>

            {/* Example questions */}
            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 6 }}>Try asking:</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {EXAMPLE_QUESTIONS.slice(0, 4).map(q => (
                  <button key={q} className="btn btn-ghost btn-sm"
                    onClick={() => setQuestion(q)}
                    aria-label={`Use example: ${q}`}>
                    {q}
                  </button>
                ))}
              </div>
            </div>

            {/* Text input */}
            <label htmlFor="question-input">Your Question</label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input
                id="question-input"
                className="input"
                type="text"
                placeholder="e.g. What is on the table?"
                value={question}
                onChange={e => setQuestion(e.target.value)}
                onKeyDown={handleKeyDown}
                aria-label="Type your question about the image"
              />
              {voiceSupported && (
                <button
                  className={`btn ${isListening ? 'btn-danger' : 'btn-purple'}`}
                  onClick={isListening ? stopListening : startListening}
                  aria-label={isListening ? 'Stop listening' : 'Speak your question'}
                  title="Speak your question"
                >
                  {isListening ? '🔴' : '🎤'}
                </button>
              )}
            </div>
            {voiceError && <div className="alert alert-warning" style={{ marginBottom: 8 }} role="alert">{voiceError}</div>}
            {transcript && <div className="alert alert-info" style={{ marginBottom: 8 }} role="status">🎤 Heard: "{transcript}"</div>}

            <button className="btn btn-primary btn-lg" onClick={handleAsk}
              disabled={isAsking || !question.trim() || !capturedFrame}
              aria-label="Ask VisionMate your question"
              style={{ width: '100%' }}>
              {isAsking ? <><span className="spinner" />Asking Gemini…</> : '💬 Ask VisionMate'}
            </button>

            {!capturedFrame && (
              <div className="alert alert-warning" style={{ marginTop: 10 }} role="status">
                ⚠️ Capture a camera frame or upload an image first.
              </div>
            )}

            {/* Answer */}
            {result && !isAsking && (
              <div style={{ marginTop: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h3>Answer</h3>
                  <button className="btn btn-ghost btn-sm" onClick={() => speak(result.announcement, { force: true })}
                    aria-label="Repeat answer">🔁 Repeat</button>
                </div>
                {result.question && (
                  <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', marginBottom: 8, fontSize: '0.9rem' }}>
                    Q: {result.question}
                  </div>
                )}
                <div className={`alert ${result.success ? 'alert-success' : 'alert-error'}`}>
                  {result.success ? '✅ ' : '❌ '}
                  {result.latency_ms && <span style={{ float: 'right', fontSize: '0.75rem', opacity: 0.6 }}>{result.latency_ms}ms</span>}
                </div>
                <div className="result-panel" style={{ marginTop: 8 }} aria-live="polite" aria-label="Answer from VisionMate">
                  {result.answer || result.error || 'No answer returned.'}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

