import React from 'react';
import { Link } from 'react-router-dom';
import { useSpeechContext } from '../App';

const FEATURES = [
  {
    emoji: '🎯',
    title: 'Live Object Detection',
    desc: 'Real-time YOLO AI detects people, furniture, bottles, laptops, and 80+ objects from your webcam.',
    to: '/detect',
    color: 'var(--accent-blue)',
    keys: 'Start Detection',
  },
  {
    emoji: '🌐',
    title: 'AI Scene Description',
    desc: 'Gemini Vision AI analyzes your surroundings and delivers a clear, spoken description of what it sees.',
    to: '/scene',
    color: 'var(--accent-purple)',
    keys: 'Describe Scene',
  },
  {
    emoji: '📄',
    title: 'Text Reader (OCR)',
    desc: 'Point your camera at printed text — books, signs, labels — and hear it read aloud instantly.',
    to: '/ocr',
    color: 'var(--accent-green)',
    keys: 'Read Text',
  },
  {
    emoji: '💬',
    title: 'Ask VisionMate',
    desc: 'Ask any question about what the camera sees. "What color is the bottle?" — answered by Gemini AI.',
    to: '/ask',
    color: 'var(--accent-yellow)',
    keys: 'Ask a Question',
  },
];

export default function HomePage() {
  const { speak } = useSpeechContext();

  return (
    <div className="page-container">
      {/* Hero */}
      <section className="section" style={{ textAlign: 'center', paddingTop: 32, paddingBottom: 16 }}>
        <div style={{ fontSize: '4rem', marginBottom: 12 }} aria-hidden="true">👁</div>
        <h1 style={{ fontSize: '2.5rem', background: 'linear-gradient(90deg,#3b82f6,#a855f7)', WebkitBackgroundClip:'text', WebkitTextFillColor:'transparent' }}>
          VisionMate
        </h1>
        <p style={{ fontSize: '1.1rem', color: 'var(--text-secondary)', maxWidth: 560, margin: '12px auto 24px' }}>
          AI-powered visual and voice assistant for visually impaired users.
          Understand your surroundings using real-time computer vision and AI.
        </p>
        <button
          className="btn btn-primary btn-lg"
          onClick={() => speak('Welcome to VisionMate. Use the navigation bar to access Object Detection, Scene Description, Text Reader, or Ask VisionMate features.')}
          aria-label="Hear welcome message"
        >
          🔊 Hear Welcome
        </button>
        <div style={{ marginTop: 12, color: 'var(--text-muted)', fontSize: '0.85rem' }}>
          ⚠️ VisionMate is an assistive aid only and is not a certified navigation or safety device.
        </div>
      </section>

      {/* Feature cards */}
      <section className="section">
        <h2 style={{ textAlign: 'center', marginBottom: 24 }}>All Features</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20 }}>
          {FEATURES.map(({ emoji, title, desc, to, color, keys }) => (
            <div key={to} className="card" style={{ borderTop: `4px solid ${color}` }}>
              <div style={{ fontSize: '2rem', marginBottom: 10 }} aria-hidden="true">{emoji}</div>
              <h3 style={{ color }}>{title}</h3>
              <p style={{ fontSize: '0.9rem', marginBottom: 16 }}>{desc}</p>
              <Link
                to={to}
                className="btn btn-ghost btn-sm"
                style={{ borderColor: color, color }}
                aria-label={`Go to ${title}`}
              >
                → {keys}
              </Link>
            </div>
          ))}
        </div>
      </section>

      {/* Voice command guide */}
      <section className="section">
        <div className="card">
          <h2>🎤 Voice Commands</h2>
          <p>Use the microphone button on each page or say any of these phrases:</p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10, marginTop: 12 }}>
            {[
              '"Describe my surroundings"',
              '"What objects can you see?"',
              '"Read this text"',
              '"What is in front of me?"',
              '"Stop speaking"',
              '"Repeat that"',
              '"What color is the bottle?"',
              '"Is there a laptop in view?"',
            ].map(cmd => (
              <div key={cmd} style={{
                background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                borderRadius: 8, padding: '10px 14px', fontSize: '0.875rem', color: 'var(--text-secondary)',
                fontStyle: 'italic'
              }}>
                {cmd}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quick keyboard guide */}
      <section className="section">
        <div className="card">
          <h2>⌨️ Keyboard Shortcuts</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8, marginTop: 8 }}>
            {[
              ['Tab', 'Navigate between controls'],
              ['Enter / Space', 'Activate button'],
              ['Esc', 'Stop speech / close dialog'],
            ].map(([key, desc]) => (
              <div key={key} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <code style={{
                  background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                  borderRadius: 4, padding: '2px 8px', fontSize: '0.85rem', whiteSpace: 'nowrap'
                }}>{key}</code>
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

