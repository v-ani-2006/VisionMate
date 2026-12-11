import { useRef, useCallback, useState } from 'react';

/**
 * useSpeech — Centralized speech synthesis hook.
 * Manages the browser Web Speech API (SpeechSynthesis) with:
 * - Queue management so only one utterance plays at a time
 * - Stop/repeat controls
 * - Duplicate announcement prevention
 * - Configurable rate and voice
 */
export function useSpeech() {
  const lastSpokenRef = useRef('');
  const utteranceRef = useRef(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const stop = useCallback(() => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, []);

  const speak = useCallback((text, { rate = 1.0, force = false } = {}) => {
    if (!text || !text.trim()) return;
    if (!window.speechSynthesis) {
      console.warn('Speech synthesis not supported in this browser.');
      return;
    }

    const clean = text.trim();

    // Prevent duplicate consecutive announcements unless forced
    if (!force && clean === lastSpokenRef.current) return;

    // Cancel any ongoing speech before speaking
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.rate = Math.max(0.5, Math.min(2.0, rate));
    utterance.pitch = 1.0;
    utterance.volume = 1.0;
    utterance.lang = 'en-US';

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = (e) => {
      if (e.error !== 'interrupted') {
        console.error('Speech synthesis error:', e.error);
      }
      setIsSpeaking(false);
    };

    lastSpokenRef.current = clean;
    utteranceRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  }, []);

  const repeat = useCallback(() => {
    if (lastSpokenRef.current) {
      speak(lastSpokenRef.current, { force: true });
    }
  }, [speak]);

  return { speak, stop, repeat, isSpeaking, lastSpoken: lastSpokenRef.current };
}

