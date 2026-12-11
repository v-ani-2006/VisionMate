import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useSpeechContext } from '../App';
import { ENDPOINTS } from '../config';

export default function SettingsPage() {
  const { speak, speechRate, setSpeechRate } = useSpeechContext();

  const [apiKey, setApiKey] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState(null);
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState(null);
  const [settings, setSettings] = useState(null);
  const [showKey, setShowKey] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const [hRes, sRes] = await Promise.all([
        axios.get(ENDPOINTS.health),
        axios.get(ENDPOINTS.settings),
      ]);
      setHealth(hRes.data);
      setSettings(sRes.data);
      setHealthError(null);
    } catch (err) {
      setHealthError('Could not connect to VisionMate backend on port 8001. Make sure the backend is running.');
    }
  }, []);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  const handleSaveApiKey = useCallback(async () => {
    if (!apiKey.trim()) { speak('Please enter a Gemini API key.'); return; }
    setIsSaving(true);
    setSaveStatus(null);
    try {
      const res = await axios.post(ENDPOINTS.settings, { gemini_api_key: apiKey.trim() });
      setSaveStatus({ type: 'success', msg: res.data.gemini_configured ? 'API key saved and Gemini is now configured.' : 'Key saved but could not verify.' });
      speak('Gemini API key saved successfully.');
      setApiKey('');
      fetchStatus();
    } catch (err) {
      const msg = err.response?.data?.detail || err.message;
      setSaveStatus({ type: 'error', msg: 'Failed to save: ' + msg });
    } finally {
      setIsSaving(false);
    }
  }, [apiKey, speak, fetchStatus]);

  const handleTestSpeech = useCallback(() => {
    speak('VisionMate speech system is working. This is a test message.', { force: true });
  }, [speak]);

  return (
    <div className="page-container">
      <section className="section">
        <h1>⚙️ Settings & Accessibility</h1>
        <p>Configure your Gemini API key, speech speed, and check system status.</p>
      </section>

      {/* Backend status */}
      <section className="section">
        <div className="card">
          <h2>🖥️ System Status</h2>
          {healthError && (
            <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
              <span>❌</span>
              <div>
                <strong>Backend Unreachable</strong><br />
                {healthError}
              </div>
            </div>
          )}
          {health && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
              {/* Backend */}
              <div style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: 16 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: 4 }}>Backend</div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="badge badge-green">● Running</span>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Port {health.ports?.backend}</span>
                </div>
              </div>
              {/* Frontend port */}
              <div style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: 16 }}>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: 4 }}>Frontend</div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <span className="badge badge-green">● Running</span>
                  <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Port {health.ports?.expected_frontend}</span>
                </div>
              </div>
              {/* YOLO */}
              {health.components?.yolo_detector && (
                <div style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: 16 }}>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: 4 }}>Object Detection (YOLO)</div>
                  <span className={`badge ${health.components.yolo_detector.loaded ? 'badge-green' : 'badge-yellow'}`}>
                    {health.components.yolo_detector.status}
                  </span>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    {health.components.yolo_detector.model}
                  </div>
                </div>
              )}
              {/* OCR */}
              {health.components?.ocr_engine && (
                <div style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: 16 }}>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: 4 }}>OCR Engine (EasyOCR)</div>
                  <span className={`badge ${health.components.ocr_engine.loaded ? 'badge-green' : 'badge-yellow'}`}>
                    {health.components.ocr_engine.status}
                  </span>
                </div>
              )}
              {/* Gemini */}
              {health.components?.gemini_vision && (
                <div style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: 16 }}>
                  <div style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginBottom: 4 }}>Gemini Vision AI</div>
                  <span className={`badge ${health.components.gemini_vision.configured ? 'badge-green' : 'badge-red'}`}>
                    {health.components.gemini_vision.configured ? '● Ready' : '● Needs API Key'}
                  </span>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    {health.components.gemini_vision.model}
                  </div>
                </div>
              )}
            </div>
          )}
          <button className="btn btn-ghost btn-sm" onClick={fetchStatus} style={{ marginTop: 16 }}
            aria-label="Refresh status">🔄 Refresh Status</button>
        </div>
      </section>

      {/* Gemini API Key */}
      <section className="section">
        <div className="card">
          <h2>🔑 Gemini API Key</h2>
          {settings?.gemini_configured ? (
            <div className="alert alert-success" style={{ marginBottom: 16 }} role="status">
              <span>✅</span>
              <div>
                Gemini is configured. Current key: <code>{settings.masked_api_key}</code><br />
                You can enter a new key below to update it.
              </div>
            </div>
          ) : (
            <div className="alert alert-warning" style={{ marginBottom: 16 }} role="alert">
              <span>⚠️</span>
              <div>
                <strong>Gemini API key not configured.</strong><br />
                Scene Description and Visual Question Answering require a Google Gemini API key.<br />
                Get one free at <a href="https://aistudio.google.com/" target="_blank" rel="noreferrer"
                  style={{ color: 'var(--accent-blue)' }}>Google AI Studio</a>.
              </div>
            </div>
          )}
          <label htmlFor="api-key-input">Enter or update your Gemini API key</label>
          <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
            <input
              id="api-key-input"
              className="input"
              type={showKey ? 'text' : 'password'}
              placeholder="AIza..."
              value={apiKey}
              onChange={e => setApiKey(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSaveApiKey()}
              aria-label="Gemini API key"
              autoComplete="off"
            />
            <button className="btn btn-ghost btn-sm" onClick={() => setShowKey(v => !v)}
              aria-label={showKey ? 'Hide API key' : 'Show API key'}>
              {showKey ? '🙈' : '👁'}
            </button>
          </div>
          <button className="btn btn-primary" onClick={handleSaveApiKey} disabled={isSaving || !apiKey.trim()}
            aria-label="Save Gemini API key">
            {isSaving ? <><span className="spinner" />Saving…</> : '💾 Save API Key'}
          </button>
          {saveStatus && (
            <div className={`alert ${saveStatus.type === 'success' ? 'alert-success' : 'alert-error'}`}
              style={{ marginTop: 12 }} role="status">
              {saveStatus.msg}
            </div>
          )}
        </div>
      </section>

      {/* Speech settings */}
      <section className="section">
        <div className="card">
          <h2>🔊 Speech Settings</h2>
          <label htmlFor="speech-rate">
            Speech Rate: <strong>{speechRate.toFixed(1)}x</strong>
          </label>
          <input
            id="speech-rate"
            type="range"
            min="0.5" max="2.0" step="0.1"
            value={speechRate}
            onChange={e => setSpeechRate(parseFloat(e.target.value))}
            style={{ width: '100%', marginBottom: 16, accentColor: 'var(--accent-blue)' }}
            aria-label="Adjust speech rate"
          />
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" onClick={handleTestSpeech} aria-label="Test speech synthesis">
              🔊 Test Speech
            </button>
            <button className="btn btn-ghost" onClick={() => setSpeechRate(1.0)} aria-label="Reset speech rate to normal">
              ↩ Reset to Normal
            </button>
          </div>
        </div>
      </section>

      {/* Accessibility info */}
      <section className="section">
        <div className="card">
          <h2>♿ Accessibility</h2>
          <ul style={{ color: 'var(--text-secondary)', paddingLeft: 20, lineHeight: 2 }}>
            <li>All buttons are keyboard accessible (Tab + Enter/Space).</li>
            <li>Skip-to-content link available at page top (press Tab on load).</li>
            <li>Visible focus indicators on all interactive elements.</li>
            <li>ARIA labels on all controls for screen readers.</li>
            <li>Live regions announce detection and AI results.</li>
            <li>High contrast dark theme with accessible color choices.</li>
            <li>Speech rate adjustable from 0.5× to 2.0× above.</li>
          </ul>
          <div className="alert alert-warning" style={{ marginTop: 16 }} role="note">
            ⚠️ <strong>Safety notice:</strong> VisionMate is an assistive aid only.
            It is not a certified navigation or obstacle-avoidance system and cannot guarantee physical safety.
          </div>
        </div>
      </section>
    </div>
  );
}

