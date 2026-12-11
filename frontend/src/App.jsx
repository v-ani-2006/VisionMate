import React, { useState, useCallback, createContext, useContext } from 'react';
import { Routes, Route, NavLink } from 'react-router-dom';
import { useSpeech } from './hooks/useSpeech';
import VoiceHomePage from './pages/VoiceHomePage';
import DetectionPage from './pages/DetectionPage';
import ScenePage from './pages/ScenePage';
import OCRPage from './pages/OCRPage';
import VQAPage from './pages/VQAPage';
import SettingsPage from './pages/SettingsPage';

// Global speech context — shared across all pages
export const SpeechContext = createContext(null);
export const useSpeechContext = () => useContext(SpeechContext);

const NAV_ITEMS = [
  { to: '/',        label: 'Home',          emoji: '🎤' },
  { to: '/detect',  label: 'Object Detect', emoji: '🎯' },
  { to: '/scene',   label: 'Scene AI',      emoji: '🌐' },
  { to: '/ocr',     label: 'Text Reader',   emoji: '📄' },
  { to: '/ask',     label: 'Ask VisionMate',emoji: '💬' },
  { to: '/settings',label: 'Settings',      emoji: '⚙️'  },
];

export default function App() {
  const speech = useSpeech();
  const [speechRate, setSpeechRate] = useState(1.0);

  const speakWithRate = useCallback((text, opts = {}) => {
    speech.speak(text, { rate: speechRate, ...opts });
  }, [speech, speechRate]);

  const contextValue = {
    ...speech,
    speak: speakWithRate,
    speechRate,
    setSpeechRate,
  };

  return (
    <SpeechContext.Provider value={contextValue}>
      <a href="#main-content" className="btn btn-primary"
        style={{ position: 'absolute', left: '-999px', top: 4, zIndex: 9999 }}
        onFocus={e => e.target.style.left = '8px'}
        onBlur={e => e.target.style.left = '-999px'}
        aria-label="Skip to main content">
        Skip to main content
      </a>

      <nav className="nav" role="navigation" aria-label="Main navigation">
        <div className="nav-inner">
          <span className="nav-brand" aria-label="VisionMate">🎤 VisionMate</span>
          {NAV_ITEMS.map(({ to, label, emoji }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
              aria-label={label}
            >
              <span aria-hidden="true">{emoji}</span>
              {label}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* Global speaking indicator bar */}
      {speech.isSpeaking && (
        <div style={{
          background: 'rgba(34,197,94,0.1)', borderBottom: '1px solid rgba(34,197,94,0.3)',
          padding: '8px 24px', display: 'flex', alignItems: 'center', gap: 16
        }} role="status" aria-live="polite">
          <span className="speaking-indicator">
            <span className="speaking-dot" aria-hidden="true" />
            Speaking…
          </span>
          <button className="btn btn-sm btn-ghost" onClick={speech.stop} aria-label="Stop speaking">
            ⏹ Stop
          </button>
          <button className="btn btn-sm btn-ghost" onClick={speech.repeat} aria-label="Repeat last spoken text">
            🔁 Repeat
          </button>
        </div>
      )}

      <main id="main-content" role="main">
        <Routes>
          <Route path="/"        element={<VoiceHomePage />} />
          <Route path="/detect"  element={<DetectionPage />} />
          <Route path="/scene"   element={<ScenePage />} />
          <Route path="/ocr"     element={<OCRPage />} />
          <Route path="/ask"     element={<VQAPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </SpeechContext.Provider>
  );
}
