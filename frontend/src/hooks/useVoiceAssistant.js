import { useRef, useState, useCallback, useEffect } from 'react';
import axios from 'axios';
import { ENDPOINTS } from '../config';

/**
 * useVoiceAssistant — Centralized voice command engine for VisionMate.
 *
 * FIXES applied (2026-11-22):
 * 1. parseCommand: STOP_DETECTION checked BEFORE START_DETECTION to prevent
 *    "start detection" matching "stop detect" regex. Added explicit word boundaries.
 * 2. stopDetection: only speaks announcement if detection was actually running.
 *    Silent parameter for cleanup/unmount paths.
 * 3. Component unmount: uses silent cleanup, never speaks "stopped".
 * 4. visibilitychange: stops everything when tab becomes hidden.
 * 5. Camera released after one-shot operations (scene, OCR, VQA).
 * 6. Recognition auto-restart works DURING detection (mic stays live).
 * 7. Removed infinite recursion in UNKNOWN handler.
 * 8. Session guard prevents stale async results from speaking after cancel.
 */
export function useVoiceAssistant({
  videoRef,
  captureFrame,
  startCamera,
  stopCamera,
  isActive,
  speak,
  stop,
  isSpeaking,
  repeat,
} = {}) {
  // ── State ──────────────────────────────────────────────────────────────────
  const [assistantState, setAssistantState] = useState('idle');
  const [transcript, setTranscript] = useState('');
  const [lastCommand, setLastCommand] = useState('');
  const [lastResponse, setLastResponse] = useState('');
  const [statusMessage, setStatusMessage] = useState('Press the microphone to start');
  const [error, setError] = useState(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [detections, setDetections] = useState([]);
  const [isSupported] = useState(
    () => 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window
  );

  // ── Refs ───────────────────────────────────────────────────────────────────
  const recognitionRef = useRef(null);
  const isListeningRef = useRef(false);
  const autoRestartRef = useRef(false);
  const isSpeakingRef = useRef(false);
  const isDetectingRef = useRef(false);
  const wsRef = useRef(null);
  const intervalRef = useRef(null);
  const lastResponseRef = useRef('');
  const isActiveRef = useRef(false);
  const sessionIdRef = useRef(0);        // incremented on deactivate; stale ops check this
  const pageVisibleRef = useRef(true);

  useEffect(() => { isSpeakingRef.current = isSpeaking; }, [isSpeaking]);
  useEffect(() => { isActiveRef.current = isActive; }, [isActive]);
  useEffect(() => { isDetectingRef.current = isDetecting; }, [isDetecting]);

  // ── Helpers ────────────────────────────────────────────────────────────────

  const setResponse = useCallback((text) => {
    setLastResponse(text);
    lastResponseRef.current = text;
  }, []);

  const log = useCallback((tag, msg) => {
    console.log(`[VoiceAssistant:${tag}] ${msg}`);
  }, []);

  // ── Command Parser ─────────────────────────────────────────────────────────
  const parseCommand = useCallback((text) => {
    const t = text.toLowerCase().trim();

    // STOP_SPEAKING must be checked first — "stop speaking" should never match stop detection
    if (/\b(stop speak|stop talking|be quiet|silence|shut up|quiet)\b/.test(t))
      return 'STOP_SPEAKING';

    if (/\b(repeat|say that again|what did you say)\b/.test(t))
      return 'REPEAT';

    // STOP_DETECTION must be checked BEFORE START_DETECTION
    // "stop detection" contains "detection" which the start regex could also match
    if (/\b(stop detect|stop object|stop scan|stop looking)\b/.test(t))
      return 'STOP_DETECTION';

    // START_DETECTION — require explicit "start" or "detect objects" / "scan for"
    if (/\b(start detect|start object|detect object|start scan|look for objects)\b/.test(t))
      return 'START_DETECTION';

    // "what objects" is a question about objects → detection start
    if (/\bwhat objects\b/.test(t))
      return 'START_DETECTION';

    if (/\b(read text|read this|what does it say|read the|ocr|read sign|read label|read book)\b/.test(t))
      return 'READ_TEXT';

    if (/\b(describe|surroundings|around me|what is around|scene|look around)\b/.test(t) ||
        /\bwhat is in front\b/.test(t) || /\bwhat('s| is) (in front|nearby|around)\b/.test(t))
      return 'DESCRIBE_SCENE';

    // VQA — questions not covered above
    if (/^(what|who|where|how|is there|are there|can you see|do you see|tell me)\b/.test(t) ||
        /\?/.test(t))
      return 'ASK_QUESTION';

    // "scan" alone → detection
    if (/\bscan\b/.test(t))
      return 'START_DETECTION';

    return 'UNKNOWN';
  }, []);

  // ── Camera helpers ─────────────────────────────────────────────────────────

  const ensureCameraReady = useCallback(async () => {
    if (!isActiveRef.current) {
      log('camera', 'Starting camera…');
      await startCamera();
      const video = videoRef?.current;
      if (video) {
        let waited = 0;
        while ((!video.videoWidth || !video.videoHeight) && waited < 3000) {
          await new Promise(r => setTimeout(r, 100));
          waited += 100;
        }
        log('camera', `Camera ready: ${video.videoWidth}×${video.videoHeight}`);
      }
    }
  }, [startCamera, videoRef, log]);

  const releaseCamera = useCallback(() => {
    if (isActiveRef.current && !isDetectingRef.current) {
      log('camera', 'Releasing camera (one-shot operation complete)');
      stopCamera();
    }
  }, [stopCamera, log]);

  const captureAndCheck = useCallback(async () => {
    await ensureCameraReady();
    await new Promise(r => setTimeout(r, 300));
    const frame = captureFrame(0.9);
    if (!frame) throw new Error('Could not capture camera frame. Ensure camera is active and try again.');
    log('camera', 'Frame captured successfully');
    return frame;
  }, [captureFrame, ensureCameraReady, log]);

  // ── Detection (YOLO WebSocket) ─────────────────────────────────────────────

  const DETECTION_INTERVAL_MS = 800;

  const handleDetectionResult = useCallback((data) => {
    if (!data || data.error) return;
    if (!isDetectingRef.current) return; // discard stale results
    const dets = data.detections || [];
    setDetections(dets);
    if (data.should_speak && data.announcement) {
      speak(data.announcement);
      setResponse(data.announcement);
    }
  }, [speak, setResponse]);

  const startDetection = useCallback(async () => {
    if (isDetectingRef.current) {
      log('detection', 'Already detecting, ignoring duplicate start');
      speak('Object detection is already running.');
      return;
    }
    log('detection', 'Starting object detection…');
    setStatusMessage('Starting object detection…');
    try {
      await ensureCameraReady();
    } catch (e) {
      setError('Camera error: ' + e.message);
      speak('Could not access the camera. Please check camera permissions.');
      return;
    }

    isDetectingRef.current = true;
    setIsDetecting(true);
    setDetections([]);

    try { await axios.post(ENDPOINTS.detectReset); } catch (_) {}

    const ws = new WebSocket(ENDPOINTS.detectWS);
    wsRef.current = ws;

    ws.onopen = () => {
      log('detection', 'WebSocket connected, starting frame loop');
      setStatusMessage('Object detection active — listening for "stop detection"');
      intervalRef.current = setInterval(() => {
        if (!isDetectingRef.current) return;
        const ws2 = wsRef.current;
        if (!ws2 || ws2.readyState !== WebSocket.OPEN) return;
        const frame = captureFrame(0.8);
        if (!frame) return;
        ws2.send(JSON.stringify({ image: frame }));
      }, DETECTION_INTERVAL_MS);
    };

    ws.onmessage = (e) => {
      try { handleDetectionResult(JSON.parse(e.data)); } catch (_) {}
    };

    ws.onerror = () => {
      log('detection', 'WebSocket error — falling back to REST polling');
      clearInterval(intervalRef.current);
      intervalRef.current = setInterval(async () => {
        if (!isDetectingRef.current) return;
        const frame = captureFrame(0.8);
        if (!frame) return;
        try {
          const res = await axios.post(ENDPOINTS.detect, { image: frame });
          handleDetectionResult(res.data);
        } catch (_) {}
      }, DETECTION_INTERVAL_MS * 2);
    };

    ws.onclose = () => {
      if (!isDetectingRef.current) return;
      clearInterval(intervalRef.current);
      intervalRef.current = setInterval(async () => {
        if (!isDetectingRef.current) return;
        const frame = captureFrame(0.8);
        if (!frame) return;
        try {
          const res = await axios.post(ENDPOINTS.detect, { image: frame });
          handleDetectionResult(res.data);
        } catch (_) {}
      }, DETECTION_INTERVAL_MS * 2);
    };

    speak('Object detection started. I will announce objects as I detect them.');
    setResponse('Object detection started.');
    setAssistantState('idle'); // allow mic to restart
  }, [ensureCameraReady, captureFrame, handleDetectionResult, speak, setResponse, log]);

  /**
   * Stop detection.
   * @param {boolean} silent — if true, do not speak the stop announcement (used for cleanup/unmount/tab-hide)
   */
  const stopDetection = useCallback((silent = false) => {
    const wasDetecting = isDetectingRef.current;
    isDetectingRef.current = false;
    clearInterval(intervalRef.current);
    intervalRef.current = null;
    if (wsRef.current) {
      try { wsRef.current.close(); } catch (_) {}
      wsRef.current = null;
    }
    setIsDetecting(false);
    setDetections([]);

    if (wasDetecting) {
      log('detection', `Detection stopped (silent=${silent})`);
      stopCamera();
      if (!silent) {
        setStatusMessage('Detection stopped.');
        speak('Object detection stopped.');
        setResponse('Object detection stopped.');
      }
    }
  }, [speak, setResponse, stopCamera, log]);

  // ── Feature Actions ────────────────────────────────────────────────────────

  const describeScene = useCallback(async () => {
    const mySession = sessionIdRef.current;
    setStatusMessage('Capturing image for scene analysis…');
    setAssistantState('processing');
    speak('Analyzing your surroundings. Please wait.');
    try {
      const frame = await captureAndCheck();
      releaseCamera(); // release camera while waiting for Gemini
      log('scene', 'Sending image to Gemini…');
      setStatusMessage('Sending to Gemini AI…');
      const res = await axios.post(ENDPOINTS.sceneDescribe, { image: frame }, { timeout: 30000 });
      if (sessionIdRef.current !== mySession) { log('scene', 'Stale response ignored'); return; }
      const text = res.data?.description || res.data?.announcement || 'Could not describe the scene.';
      log('scene', `Got description: ${text.substring(0, 60)}…`);
      setResponse(text);
      speak(text, { force: true });
      setStatusMessage('Scene described.');
    } catch (e) {
      if (sessionIdRef.current !== mySession) return;
      const msg = e.response?.data?.detail || e.message || 'Scene description failed.';
      setError(msg);
      speak('Sorry, scene description failed. ' + msg);
    } finally {
      releaseCamera();
      setAssistantState('idle');
    }
  }, [captureAndCheck, releaseCamera, speak, setResponse, log]);

  const readText = useCallback(async () => {
    const mySession = sessionIdRef.current;
    setStatusMessage('Capturing image for text recognition…');
    setAssistantState('processing');
    speak('Reading text from camera. Please wait.');
    try {
      const frame = await captureAndCheck();
      releaseCamera();
      log('ocr', 'Sending image to OCR…');
      setStatusMessage('Running OCR — please wait…');
      const res = await axios.post(ENDPOINTS.ocr, { image: frame }, { timeout: 120000 });
      if (sessionIdRef.current !== mySession) { log('ocr', 'Stale response ignored'); return; }
      const data = res.data;
      if (!data.has_text) {
        const msg = 'No readable text found in the image. Try moving closer or improving lighting.';
        speak(msg);
        setResponse(msg);
      } else {
        const text = data.announcement || data.full_text || 'Text found but could not be read.';
        log('ocr', `OCR result: ${text.substring(0, 60)}…`);
        speak(text, { force: true });
        setResponse(text);
      }
      setStatusMessage('Text reading complete.');
    } catch (e) {
      if (sessionIdRef.current !== mySession) return;
      const msg = e.code === 'ECONNABORTED'
        ? 'OCR timed out. The model may still be loading. Please try again.'
        : (e.response?.data?.detail || e.message || 'OCR failed.');
      setError(msg);
      speak('Sorry, text reading failed. ' + msg);
    } finally {
      releaseCamera();
      setAssistantState('idle');
    }
  }, [captureAndCheck, releaseCamera, speak, setResponse, log]);

  const askQuestion = useCallback(async (question) => {
    if (!question) return;
    const mySession = sessionIdRef.current;
    setStatusMessage(`Processing: "${question}"`);
    setAssistantState('processing');
    speak('Let me look at that for you.');
    try {
      const frame = await captureAndCheck();
      releaseCamera();
      log('vqa', `Asking Gemini: "${question}"`);
      setStatusMessage('Asking Gemini AI…');
      const res = await axios.post(ENDPOINTS.vqa, { image: frame, question }, { timeout: 30000 });
      if (sessionIdRef.current !== mySession) { log('vqa', 'Stale response ignored'); return; }
      const answer = res.data?.answer || res.data?.announcement || 'I could not find an answer.';
      log('vqa', `Answer: ${answer.substring(0, 60)}…`);
      speak(answer, { force: true });
      setResponse(answer);
      setStatusMessage('Question answered.');
    } catch (e) {
      if (sessionIdRef.current !== mySession) return;
      const msg = e.response?.data?.detail || e.message || 'Question answering failed.';
      setError(msg);
      speak('Sorry, I could not answer that question. ' + msg);
    } finally {
      releaseCamera();
      setAssistantState('idle');
    }
  }, [captureAndCheck, releaseCamera, speak, setResponse, log]);

  // ── Command Router ─────────────────────────────────────────────────────────

  const handleTranscript = useCallback(async (text) => {
    if (!text?.trim()) return;
    setTranscript(text);
    setLastCommand(text);
    setError(null);

    const action = parseCommand(text);
    log('router', `Heard: "${text}" → Action: ${action}`);

    switch (action) {
      case 'STOP_SPEAKING':
        stop();
        setStatusMessage('Speech stopped.');
        setResponse('Speech stopped.');
        break;

      case 'REPEAT':
        if (lastResponseRef.current) {
          speak(lastResponseRef.current, { force: true });
          setStatusMessage('Repeating last response…');
        } else {
          speak('Nothing to repeat yet.');
        }
        break;

      case 'START_DETECTION':
        await startDetection();
        break;

      case 'STOP_DETECTION':
        if (isDetectingRef.current) {
          stopDetection(false);
        } else {
          speak('Object detection is not currently running.');
        }
        break;

      case 'DESCRIBE_SCENE':
        await describeScene();
        break;

      case 'READ_TEXT':
        await readText();
        break;

      case 'ASK_QUESTION':
        await askQuestion(text);
        break;

      default:
        // No backend fallback recursion — just announce help
        speak(`I heard: "${text}". Try saying describe my surroundings, read this text, or start object detection.`);
        setStatusMessage('Command not recognized. Try again.');
        break;
    }
  }, [parseCommand, stop, speak, startDetection, stopDetection,
      describeScene, readText, askQuestion, setResponse, log]);

  // ── Speech Recognition ─────────────────────────────────────────────────────

  const stopListening = useCallback(() => {
    autoRestartRef.current = false;
    isListeningRef.current = false;
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch (_) {}
      recognitionRef.current = null;
    }
    setAssistantState(prev => prev === 'listening' ? 'idle' : prev);
    log('mic', 'Stopped listening');
  }, [log]);

  const startListening = useCallback(() => {
    if (!isSupported) {
      setError('Speech recognition is not supported. Use Chrome or Edge.');
      return;
    }
    if (!pageVisibleRef.current) {
      log('mic', 'Page hidden, not starting recognition');
      return;
    }
    if (isSpeakingRef.current) {
      // Poll until speech finishes, then start
      const check = setInterval(() => {
        if (!isSpeakingRef.current && autoRestartRef.current && pageVisibleRef.current) {
          clearInterval(check);
          startListening();
        } else if (!autoRestartRef.current || !pageVisibleRef.current) {
          clearInterval(check);
        }
      }, 200);
      return;
    }
    if (isListeningRef.current) return;

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onstart = () => {
      isListeningRef.current = true;
      setAssistantState('listening');
      setStatusMessage('Listening… speak your command now');
      setTranscript('');
      setError(null);
      log('mic', 'Recognition started');
    };

    recognition.onresult = async (event) => {
      const heard = event.results[0][0].transcript;
      isListeningRef.current = false;
      log('mic', `Recognized: "${heard}"`);
      setAssistantState('processing');
      setStatusMessage(`Heard: "${heard}" — processing…`);
      await handleTranscript(heard);
    };

    recognition.onerror = (event) => {
      isListeningRef.current = false;
      if (event.error === 'not-allowed') {
        autoRestartRef.current = false;
        setError('Microphone permission denied. Please allow mic access and reload.');
        setStatusMessage('Microphone permission denied.');
        setAssistantState('idle');
        log('mic', 'Permission denied');
      } else if (event.error === 'no-speech') {
        log('mic', 'No speech heard (will auto-restart)');
      } else if (event.error === 'aborted') {
        log('mic', 'Recognition aborted');
      } else {
        setError(`Recognition error: ${event.error}`);
        setAssistantState('idle');
        log('mic', `Error: ${event.error}`);
      }
    };

    recognition.onend = () => {
      isListeningRef.current = false;
      recognitionRef.current = null;
      log('mic', `Recognition ended. autoRestart=${autoRestartRef.current}, speaking=${isSpeakingRef.current}, detecting=${isDetectingRef.current}, visible=${pageVisibleRef.current}`);

      // Auto-restart if still in continuous mode AND page is visible
      if (autoRestartRef.current && pageVisibleRef.current) {
        if (isSpeakingRef.current) {
          // Wait for TTS to finish before restarting
          const check = setInterval(() => {
            if (!isSpeakingRef.current && autoRestartRef.current && pageVisibleRef.current) {
              clearInterval(check);
              setTimeout(startListening, 300);
            } else if (!autoRestartRef.current || !pageVisibleRef.current) {
              clearInterval(check);
            }
          }, 200);
        } else {
          setTimeout(startListening, 300);
        }
      }
    };

    recognitionRef.current = recognition;
    try { recognition.start(); } catch (e) {
      log('mic', `start() threw: ${e.message}`);
    }
  }, [isSupported, handleTranscript, log]);

  // ── Toggle ─────────────────────────────────────────────────────────────────

  const [hasGreeted, setHasGreeted] = useState(false);

  const toggleListening = useCallback(() => {
    if (autoRestartRef.current || isListeningRef.current) {
      log('toggle', 'Deactivating assistant');
      stopListening();
      setStatusMessage('Microphone off. Press to listen again.');
    } else {
      log('toggle', 'Activating assistant');
      autoRestartRef.current = true;
      if (!hasGreeted) {
        setHasGreeted(true);
        const welcome = 'Welcome to VisionMate. Say: describe my surroundings, start object detection, read this text, or ask me any question.';
        speak(welcome);
        setResponse(welcome);
        setStatusMessage('Welcome spoken. Listening starts after speech ends.');
        const check = setInterval(() => {
          if (!isSpeakingRef.current && autoRestartRef.current && pageVisibleRef.current) {
            clearInterval(check);
            startListening();
          } else if (!autoRestartRef.current) {
            clearInterval(check);
          }
        }, 300);
      } else {
        startListening();
      }
    }
  }, [stopListening, hasGreeted, speak, setResponse, startListening, log]);

  // ── Full Shutdown (for tab-hide and unmount) ───────────────────────────────

  const shutdownAll = useCallback((reason) => {
    log('lifecycle', `shutdownAll: ${reason}`);
    sessionIdRef.current += 1; // invalidate pending async results

    // Stop mic
    autoRestartRef.current = false;
    isListeningRef.current = false;
    if (recognitionRef.current) {
      try { recognitionRef.current.abort(); } catch (_) {}
      recognitionRef.current = null;
    }

    // Stop speech
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }

    // Stop detection (silent — never speak during cleanup)
    const wasDetecting = isDetectingRef.current;
    isDetectingRef.current = false;
    clearInterval(intervalRef.current);
    intervalRef.current = null;
    if (wsRef.current) {
      try { wsRef.current.close(); } catch (_) {}
      wsRef.current = null;
    }
    setIsDetecting(false);
    setDetections([]);

    // Release camera
    if (wasDetecting || isActiveRef.current) {
      stopCamera();
    }

    setAssistantState('idle');
    setStatusMessage('Press the microphone to start');
  }, [stopCamera, log]);

  // ── Keyboard shortcuts ─────────────────────────────────────────────────────

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'Space' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
        e.preventDefault();
        toggleListening();
      }
      if (e.code === 'Escape') {
        stop();
        stopListening();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleListening, stop, stopListening]);

  // ── Visibility change — stop everything when tab is hidden ─────────────────

  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) {
        pageVisibleRef.current = false;
        shutdownAll('tab-hidden');
      } else {
        pageVisibleRef.current = true;
        log('lifecycle', 'Tab visible again — user must reactivate manually');
        // Do NOT auto-restart anything
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [shutdownAll, log]);

  // ── Cleanup on unmount ─────────────────────────────────────────────────────

  useEffect(() => {
    return () => shutdownAll('unmount');
  }, [shutdownAll]);

  // ── Return ─────────────────────────────────────────────────────────────────

  return {
    assistantState,
    isListening: assistantState === 'listening',
    isProcessing: assistantState === 'processing',
    isDetecting,
    transcript,
    lastCommand,
    lastResponse,
    statusMessage,
    error,
    isSupported,
    detections,
    toggleListening,
    stopListening,
    stopDetection,
    startDetection,
    describeScene,
    readText,
    askQuestion,
    handleTranscript,
  };
}
