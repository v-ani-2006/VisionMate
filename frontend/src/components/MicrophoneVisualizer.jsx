import React from 'react';

/**
 * MicrophoneVisualizer — Large animated microphone button with status ring.
 *
 * States:
 *   idle        → grey, no animation
 *   listening   → blue, pulsing ring
 *   processing  → orange, spinning arc
 *   detecting   → green, slow heartbeat
 *   error       → red, solid
 */
export default function MicrophoneVisualizer({
  state = 'idle',      // 'idle' | 'listening' | 'processing' | 'detecting' | 'error'
  onClick,
  disabled = false,
  size = 120,
}) {
  const colors = {
    idle:       { ring: '#4b5563', glow: 'transparent', icon: '#9ca3af' },
    listening:  { ring: '#3b82f6', glow: 'rgba(59,130,246,0.35)', icon: '#fff' },
    processing: { ring: '#f59e0b', glow: 'rgba(245,158,11,0.3)', icon: '#fff' },
    detecting:  { ring: '#22c55e', glow: 'rgba(34,197,94,0.3)', icon: '#fff' },
    error:      { ring: '#ef4444', glow: 'rgba(239,68,68,0.3)', icon: '#fff' },
  };

  const c = colors[state] || colors.idle;
  const animClass = {
    idle:       '',
    listening:  'mic-pulse',
    processing: 'mic-spin',
    detecting:  'mic-heartbeat',
    error:      '',
  }[state] || '';

  const bgColor = {
    idle:       '#1a2235',
    listening:  '#1e3a5f',
    processing: '#2d1f00',
    detecting:  '#0f2d1a',
    error:      '#2d1515',
  }[state] || '#1a2235';

  const label = {
    idle:       'Press to activate voice assistant',
    listening:  'Listening — speak your command',
    processing: 'Processing your command',
    detecting:  'Object detection active',
    error:      'Error — press to retry',
  }[state] || 'Press to activate';

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={state === 'listening'}
      title={label}
      style={{
        position: 'relative',
        width: size,
        height: size,
        borderRadius: '50%',
        border: `4px solid ${c.ring}`,
        background: bgColor,
        boxShadow: `0 0 0 0 ${c.glow}, 0 8px 32px rgba(0,0,0,0.5)`,
        cursor: disabled ? 'not-allowed' : 'pointer',
        outline: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transition: 'background 0.3s, border-color 0.3s',
        flexShrink: 0,
      }}
      className={`mic-btn ${animClass}`}
    >
      {/* Mic SVG icon */}
      <svg
        width={size * 0.42}
        height={size * 0.42}
        viewBox="0 0 24 24"
        fill={c.icon}
        aria-hidden="true"
        style={{ transition: 'fill 0.3s' }}
      >
        {state === 'processing' ? (
          // Spinner-like icon when processing
          <>
            <circle cx="12" cy="12" r="3" />
            <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83"
              stroke={c.icon} strokeWidth="2" strokeLinecap="round" fill="none" />
          </>
        ) : (
          // Standard microphone icon
          <>
            <rect x="9" y="2" width="6" height="11" rx="3" />
            <path d="M5 10a7 7 0 0 0 14 0" stroke={c.icon} strokeWidth="2"
              strokeLinecap="round" fill="none" />
            <line x1="12" y1="17" x2="12" y2="21" stroke={c.icon} strokeWidth="2"
              strokeLinecap="round" />
            <line x1="9" y1="21" x2="15" y2="21" stroke={c.icon} strokeWidth="2"
              strokeLinecap="round" />
          </>
        )}
      </svg>

      {/* Listening ripple rings */}
      {state === 'listening' && (
        <>
          <span className="mic-ripple mic-ripple-1" style={{ borderColor: c.ring }} />
          <span className="mic-ripple mic-ripple-2" style={{ borderColor: c.ring }} />
        </>
      )}
    </button>
  );
}

