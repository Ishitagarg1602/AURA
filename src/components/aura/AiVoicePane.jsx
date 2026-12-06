import React, { useState, useRef, useEffect, useCallback } from 'react';
import AuraBlueCloudOrb, { VoiceWaveButton } from './AuraBlueCloudOrb';
import { useAuth, getUserFirstName } from '../../hooks/useAuth';
import { getRealtimeWsBase } from '../../utils/realtimeConfig';

// Strict module-level singleton audio player so two voices can NEVER overlap across turns or renders
let globalActiveAudio = null;
let globalActiveBlobUrl = null;

function stopAllAuraSpeechSync() {
  if (globalActiveAudio) {
    try {
      globalActiveAudio.onended = null;
      globalActiveAudio.onerror = null;
      globalActiveAudio.pause();
      globalActiveAudio.src = '';
    } catch {}
    globalActiveAudio = null;
  }
  if (globalActiveBlobUrl) {
    try { URL.revokeObjectURL(globalActiveBlobUrl); } catch {}
    globalActiveBlobUrl = null;
  }
  if (typeof window !== 'undefined' && window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch {}
  }
}

export default function AiVoicePane({
  problemSlug,
  language = 'JAVA',
  code = '',
  executionState,
  onPenaltyApplied = () => {}
}) {
  const { user } = useAuth();
  const currentUserId = user?.userId || 'guest_user';
  const currentUserFirstName = getUserFirstName(user);
  const prevUserKeyRef = useRef(`${currentUserId}:${currentUserFirstName}`);

  const [voiceState, setVoiceState] = useState('standby'); // 'standby' | 'listening' | 'hearing' | 'thinking' | 'speaking' | 'error'
  const [isVoiceActive, setIsVoiceActive] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [replyText, setReplyText] = useState('');
  const [iiaBadge, setIiaBadge] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [textFallback, setTextFallback] = useState('');
  const [isScreenActive, setIsScreenActive] = useState(false);
  const [voicePenaltyBanner, setVoicePenaltyBanner] = useState(null);
  const [preferredLanguage, setPreferredLanguage] = useState(() => localStorage.getItem('aura_voice_lang') || 'auto');

  const preferredLangRef = useRef(preferredLanguage);
  useEffect(() => {
    preferredLangRef.current = preferredLanguage;
    try { localStorage.setItem('aura_voice_lang', preferredLanguage); } catch {}
  }, [preferredLanguage]);

  const wsRef = useRef(null);
  const wakeRecRef = useRef(null);
  const wakeActiveRef = useRef(false);
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const animFrameRef = useRef(null);
  const recorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const isRecordingSpeechRef = useRef(false);
  const speechStartedAtRef = useRef(0);
  const lastVoiceAtRef = useRef(0);
  const isPlayingRef = useRef(false);
  const isThinkingRef = useRef(false);
  const pulseRef = useRef(null);
  const resumeTimerRef = useRef(null);
  const playbackTimerRef = useRef(null);
  const audioStartTimerRef = useRef(null);
  const isVoiceActiveRef = useRef(false);
  const activeTurnRef = useRef(0);
  const voiceGenRef = useRef(0);
  const lastTurnSourceRef = useRef('voice');
  const screenStreamRef = useRef(null);
  const screenVideoRef = useRef(null);
  const audioUnlockedRef = useRef(false);
  const micResumeLockRef = useRef(false);
  const startMicCaptureRef = useRef(null);
  const finishSegmentRef = useRef(null);

  const propsRef = useRef({
    problemSlug,
    language,
    code,
    executionState,
    userId: currentUserId,
    userName: currentUserFirstName
  });

  useEffect(() => {
    propsRef.current = {
      problemSlug,
      language,
      code,
      executionState,
      userId: currentUserId,
      userName: currentUserFirstName
    };
  }, [problemSlug, language, code, executionState, currentUserId, currentUserFirstName]);

  const unlockAudioPlayback = useCallback(() => {
    try {
      if (!audioUnlockedRef.current) {
        const silent = new Audio('data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA');
        const p = silent.play();
        if (p && p.then) {
          p.then(() => { audioUnlockedRef.current = true; }).catch(() => {});
        }
      }
    } catch {}
  }, []);

  const getCompilerError = () => {
    const es = propsRef.current.executionState;
    return (es && (es.compilerOutput || es.error)) || '';
  };

  const captureScreenFrame = useCallback(() => {
    const video = screenVideoRef.current;
    if (!video || !screenStreamRef.current || video.readyState < 2) return null;
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 1024 / (video.videoWidth || 1024));
      canvas.width = Math.round((video.videoWidth || 1024) * scale);
      canvas.height = Math.round((video.videoHeight || 576) * scale);
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.72);
    } catch {
      return null;
    }
  }, []);

  const releaseMicCapture = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try { recorderRef.current.onstop = null; recorderRef.current.stop(); } catch {}
    }
    recorderRef.current = null;
    isRecordingSpeechRef.current = false;
    if (animFrameRef.current) { cancelAnimationFrame(animFrameRef.current); animFrameRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    analyserRef.current = null;
  }, []);

  const resumeMicIfActive = useCallback(() => {
    if (isVoiceActiveRef.current) {
      setVoiceState('listening');
      if (!streamRef.current && startMicCaptureRef.current) {
        startMicCaptureRef.current().catch(() => {});
      }
    } else {
      setVoiceState('standby');
    }
  }, []);

  const clearPlaybackTimers = () => {
    if (audioStartTimerRef.current) { clearTimeout(audioStartTimerRef.current); audioStartTimerRef.current = null; }
    if (playbackTimerRef.current) { clearTimeout(playbackTimerRef.current); playbackTimerRef.current = null; }
    if (resumeTimerRef.current) { clearTimeout(resumeTimerRef.current); resumeTimerRef.current = null; }
    if (pulseRef.current) { clearInterval(pulseRef.current); pulseRef.current = null; }
  };

  const stopAllSpeechAndInvalidate = useCallback((notifyServer = true) => {
    voiceGenRef.current += 1;
    activeTurnRef.current += 1;
    isPlayingRef.current = false;
    isThinkingRef.current = false;
    clearPlaybackTimers();
    stopAllAuraSpeechSync();
    setAudioLevel(0);
    if (notifyServer && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'barge_in' }));
    }
  }, []);

  const speakWithBrowserFallback = useCallback((text, doneCb, expectedGen) => {
    if (!text || typeof window === 'undefined' || !window.speechSynthesis) return doneCb();
    if (expectedGen !== voiceGenRef.current) return;
    if (lastTurnSourceRef.current === 'voice' && !isVoiceActiveRef.current) return;

    try {
      stopAllAuraSpeechSync();
      const cleanSpeech = text.replace(/[*_`#>]/g, '').replace(/\$/g, '');
      const utter = new SpeechSynthesisUtterance(cleanSpeech);
      const voices = window.speechSynthesis.getVoices();
      const hasHindi = /[\u0900-\u097F]/.test(cleanSpeech);
      utter.lang = hasHindi ? 'hi-IN' : 'en-IN';
      const preferred = hasHindi
        ? (voices.find(v => /hi-IN|Hindi|Swara|Hemant|Kalpana|Google हिन्दी/i.test(v.name + ' ' + v.lang)) || voices[0])
        : (voices.find(v => /en-IN|India|Neerja|Ravi|Google.*English/i.test(v.name + ' ' + v.lang)) || voices[0]);
      if (preferred) utter.voice = preferred;
      utter.rate = 1.12;
      let finished = false;
      const safeDone = () => { if (!finished) { finished = true; doneCb(); } };
      utter.onend = safeDone;
      utter.onerror = safeDone;
      try { window.speechSynthesis.resume(); } catch {}
      window.speechSynthesis.speak(utter);
      setTimeout(safeDone, 18000);
    } catch {
      doneCb();
    }
  }, []);

  const playSingleReplyAudio = useCallback((payload) => {
    if (!payload) return;
    if (lastTurnSourceRef.current === 'voice' && !isVoiceActiveRef.current) return;

    // Kill ANY existing voice output immediately so two AURA voices can NEVER talk simultaneously
    stopAllAuraSpeechSync();
    clearPlaybackTimers();
    if (streamRef.current) releaseMicCapture();

    const myGen = voiceGenRef.current;
    isPlayingRef.current = true;
    setVoiceState('speaking');

    let phase = 0;
    pulseRef.current = setInterval(() => {
      phase += 0.25;
      setAudioLevel(Math.round(35 + Math.sin(phase) * 28 + Math.random() * 14));
    }, 75);

    let done = false;
    const finishAll = () => {
      if (done) return;
      done = true;
      clearPlaybackTimers();
      stopAllAuraSpeechSync();
      isPlayingRef.current = false;
      isThinkingRef.current = false;
      setAudioLevel(0);
      if (myGen !== voiceGenRef.current) return;
      resumeTimerRef.current = setTimeout(() => {
        if (myGen !== voiceGenRef.current) return;
        resumeMicIfActive();
      }, 240);
    };

    playbackTimerRef.current = setTimeout(finishAll, 30000);

    if (payload.audioBase64) {
      try {
        const bin = atob(payload.audioBase64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: payload.mimeType || 'audio/mpeg' });
        const blobUrl = URL.createObjectURL(blob);
        const audio = new Audio(blobUrl);
        globalActiveBlobUrl = blobUrl;
        globalActiveAudio = audio;
        audio.playbackRate = 1.12;
        audio.onended = finishAll;
        audio.onerror = () => speakWithBrowserFallback(payload.text, finishAll, myGen);

        audioStartTimerRef.current = setTimeout(() => {
          audioStartTimerRef.current = null;
          if (done || myGen !== voiceGenRef.current) return;
          if (lastTurnSourceRef.current === 'voice' && !isVoiceActiveRef.current) return;
          audio.play().catch(() => speakWithBrowserFallback(payload.text, finishAll, myGen));
        }, 85);
      } catch {
        speakWithBrowserFallback(payload.text, finishAll, myGen);
      }
    } else if (payload.text) {
      speakWithBrowserFallback(payload.text, finishAll, myGen);
    } else {
      finishAll();
    }
  }, [releaseMicCapture, resumeMicIfActive, speakWithBrowserFallback]);

  const ensureWebSocket = useCallback(() => {
    return new Promise((resolve, reject) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        return resolve(wsRef.current);
      }
      const ws = new WebSocket(`${getRealtimeWsBase()}/aura-live`);
      wsRef.current = ws;

      ws.onopen = () => resolve(ws);
      ws.onerror = () => reject(new Error('Failed to connect to AURA server.'));
      ws.onmessage = (event) => {
        let msg;
        try { msg = JSON.parse(event.data); } catch { return; }

        if (msg.type === 'transcript') {
          if (lastTurnSourceRef.current === 'voice' && !isVoiceActiveRef.current) return;
          setTranscript(msg.text || '');
        } else if (msg.type === 'request_screen_snapshot') {
          if (lastTurnSourceRef.current === 'voice' && !isVoiceActiveRef.current) return;
          const frame = captureScreenFrame();
          const { problemSlug: pSlug, language: lang, code: editorCode, userId: uid, userName: uName } = propsRef.current;
          ws.send(JSON.stringify({
            type: 'screen_snapshot',
            text: msg.text,
            problemSlug: pSlug || 'two-sum',
            language: lang || 'JAVA',
            code: editorCode || '',
            errorMessage: getCompilerError(),
            userId: uid || 'guest_user',
            userName: uName || 'Developer',
            preferredLanguage: preferredLangRef.current || 'auto',
            screenImageBase64: frame
          }));
        } else if (msg.type === 'hint_penalty' && msg.penalized) {
          setVoicePenaltyBanner(`Hint Penalty: -${msg.pointsDeducted} pts (Total: -${msg.totalPenaltyPoints} pts)`);
          onPenaltyApplied(msg);
        } else if (msg.type === 'iia_update' && msg.iia) {
          setIiaBadge({
            aligned: msg.iia.aligned,
            score: msg.iia.alignmentScore,
            ds: msg.iia.astMetrics?.dataStructuresDetected || []
          });
        } else if (msg.type === 'silence_ignored') {
          isThinkingRef.current = false;
          resumeMicIfActive();
        } else if (msg.type === 'ai_meta') {
          if (lastTurnSourceRef.current === 'voice' && !isVoiceActiveRef.current) return;
          activeTurnRef.current = msg.turnId;
          setReplyText('');
        } else if (msg.type === 'ai_text_delta' && msg.turnId === activeTurnRef.current) {
          if (lastTurnSourceRef.current === 'voice' && !isVoiceActiveRef.current) return;
          setReplyText((prev) => prev + msg.delta);
        } else if (msg.type === 'ai_sentence' && msg.turnId === activeTurnRef.current) {
          if (lastTurnSourceRef.current === 'voice' && !isVoiceActiveRef.current) return;
          playSingleReplyAudio({
            text: msg.text,
            audioBase64: msg.audioBase64 || null,
            mimeType: msg.mimeType || 'audio/mpeg'
          });
        } else if (msg.type === 'ai_turn_done' && msg.turnId === activeTurnRef.current) {
          if (msg.fullText) setReplyText(msg.fullText);
          if (!isPlayingRef.current) {
            isThinkingRef.current = false;
            resumeMicIfActive();
          }
        } else if (msg.type === 'error') {
          isThinkingRef.current = false;
          setErrorMessage(msg.error);
          if (isVoiceActiveRef.current) resumeMicIfActive();
          else setVoiceState('error');
        }
      };
    });
  }, [captureScreenFrame, playSingleReplyAudio, resumeMicIfActive]);

  useEffect(() => {
    const nextUserKey = `${currentUserId}:${currentUserFirstName}`;
    if (prevUserKeyRef.current === nextUserKey) return;
    prevUserKeyRef.current = nextUserKey;

    stopAllSpeechAndInvalidate(false);
    setTranscript('');
    setReplyText('');
    setIiaBadge(null);
    setErrorMessage(null);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'reset_call' }));
    }
  }, [currentUserId, currentUserFirstName, stopAllSpeechAndInvalidate]);

  const sendTurnPayload = useCallback(async ({ text = '', audioBlob = null, mimeType = 'audio/webm', source = 'voice' }) => {
    try {
      stopAllSpeechAndInvalidate(false);
      lastTurnSourceRef.current = source;
      isThinkingRef.current = true;
      setVoiceState('thinking');
      setErrorMessage(null);
      if (text) setTranscript(text);

      const ws = await ensureWebSocket();
      let audioBase64 = null;
      if (audioBlob) {
        audioBase64 = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onloadend = () => res(r.result);
          r.onerror = rej;
          r.readAsDataURL(audioBlob);
        });
      }

      const { problemSlug: pSlug, language: lang, code: editorCode, userId: uid, userName: uName } = propsRef.current;
      ws.send(JSON.stringify({
        type: 'turn',
        text,
        audioBase64,
        mimeType,
        problemSlug: pSlug || 'two-sum',
        language: lang || 'JAVA',
        code: editorCode || '',
        errorMessage: getCompilerError(),
        userId: uid || 'guest_user',
        userName: uName || 'Developer',
        preferredLanguage: preferredLangRef.current || 'auto',
        screenAvailable: !!screenStreamRef.current
      }));
    } catch (err) {
      isThinkingRef.current = false;
      setErrorMessage(err.message);
      setVoiceState(isVoiceActiveRef.current ? 'listening' : 'error');
    }
  }, [ensureWebSocket, stopAllSpeechAndInvalidate]);

  const startMicCapture = useCallback(async () => {
    if (!isVoiceActiveRef.current || micResumeLockRef.current) return;
    micResumeLockRef.current = true;
    try {
      if (!streamRef.current) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        if (!isVoiceActiveRef.current) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        streamRef.current = stream;

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        src.connect(analyser);
        analyserRef.current = analyser;
      }

      const chosenMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
      const data = new Uint8Array(analyserRef.current.fftSize);
      let noiseFloor = 1.8;

      const finishSegment = () => {
        if (!isRecordingSpeechRef.current) return;
        isRecordingSpeechRef.current = false;
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
      };
      finishSegmentRef.current = finishSegment;

      const startSegment = () => {
        if (isRecordingSpeechRef.current || !streamRef.current) return;
        isRecordingSpeechRef.current = true;
        speechStartedAtRef.current = Date.now();
        lastVoiceAtRef.current = Date.now();
        setVoiceState('hearing');

        const rec = new MediaRecorder(streamRef.current, { mimeType: chosenMime });
        recorderRef.current = rec;
        audioChunksRef.current = [];
        rec.ondataavailable = (e) => { if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data); };
        rec.onstop = () => {
          const duration = Date.now() - speechStartedAtRef.current;
          const blob = new Blob(audioChunksRef.current, { type: chosenMime });
          if (duration >= 220 && blob.size > 600 && isVoiceActiveRef.current) {
            releaseMicCapture();
            sendTurnPayload({ audioBlob: blob, mimeType: chosenMime, source: 'voice' });
          } else if (isVoiceActiveRef.current && !isPlayingRef.current && !isThinkingRef.current) {
            setVoiceState('listening');
          }
        };
        rec.start();
      };

      const loop = () => {
        if (!analyserRef.current || !isVoiceActiveRef.current) return;
        analyserRef.current.getByteTimeDomainData(data);
        let sumSq = 0;
        for (let i = 0; i < data.length; i++) {
          const sample = data[i] - 128;
          sumSq += sample * sample;
        }
        const rms = Math.sqrt(sumSq / data.length);
        const level = Math.min(100, Math.round((rms / 22) * 100));

        if (!isPlayingRef.current) {
          setAudioLevel(level);
        }

        if (!isPlayingRef.current && !isThinkingRef.current) {
          const startThresh = Math.max(3.5, Math.min(10, noiseFloor * 1.8));
          const activeThresh = Math.max(2.4, Math.min(7.5, noiseFloor * 1.35));
          const currentThresh = isRecordingSpeechRef.current ? activeThresh : startThresh;
          const now = Date.now();
          if (rms > currentThresh) {
            lastVoiceAtRef.current = now;
            if (!isRecordingSpeechRef.current) startSegment();
          } else {
            if (!isRecordingSpeechRef.current) {
              noiseFloor = Math.max(1.2, Math.min(5.0, noiseFloor * 0.94 + rms * 0.06));
            } else {
              const speechSpanMs = Math.max(0, lastVoiceAtRef.current - speechStartedAtRef.current);
              // Adaptive silence window: 5s for brief utterances, scaling up to 10s for longer explanations
              const adaptiveSilenceMs = Math.min(10000, Math.max(5000, 5000 + Math.round((speechSpanMs / 15000) * 5000)));
              if (now - lastVoiceAtRef.current > adaptiveSilenceMs) {
                finishSegment();
              }
            }
          }
        }
        animFrameRef.current = requestAnimationFrame(loop);
      };
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = requestAnimationFrame(loop);
    } finally {
      micResumeLockRef.current = false;
    }
  }, [releaseMicCapture, sendTurnPayload]);

  useEffect(() => {
    startMicCaptureRef.current = startMicCapture;
  }, [startMicCapture]);

  const startVoiceMode = useCallback(async (initialGreetingText = null) => {
    try {
      unlockAudioPlayback();
      if (wakeRecRef.current) {
        try { wakeRecRef.current.onend = null; wakeRecRef.current.abort(); } catch {}
        wakeRecRef.current = null;
      }
      await ensureWebSocket();

      isVoiceActiveRef.current = true;
      setIsVoiceActive(true);

      if (initialGreetingText) {
        releaseMicCapture();
        await sendTurnPayload({ text: initialGreetingText, source: 'voice' });
      } else {
        setVoiceState('listening');
        await startMicCapture();
      }
    } catch (err) {
      setVoiceState('error');
      setErrorMessage(err.message || 'Microphone access is required for AURA voice.');
    }
  }, [ensureWebSocket, releaseMicCapture, sendTurnPayload, startMicCapture, unlockAudioPlayback]);

  const startWakeStandby = useCallback(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || isVoiceActiveRef.current) return;
    if (wakeRecRef.current) {
      try { wakeRecRef.current.onend = null; wakeRecRef.current.abort(); } catch {}
    }

    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 5;
    rec.lang = 'en-IN';
    const WAKE_WORD_REGEX = /\b(?:hi|hey|hello|high|ok|okay|yo|i|ya)?\s*(?:aura|ara|ora|laura|aurora|aara|oria|nora)\b[,:\s]*(.*)/i;

    rec.onresult = (ev) => {
      if (isVoiceActiveRef.current) return;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const result = ev.results[i];
        const altCount = Math.min(result.length || 1, 5);
        for (let alt = 0; alt < altCount; alt++) {
          const text = (result[alt]?.transcript || '').trim();
          const match = text.match(WAKE_WORD_REGEX);
          if (match) {
            const trailing = (match[1] || '').trim();
            startVoiceMode(trailing || 'Hi AURA');
            return;
          }
        }
      }
    };

    const scheduleRestart = (delayMs = 180) => {
      setTimeout(() => {
        if (!isVoiceActiveRef.current && wakeRecRef.current === rec) {
          try { rec.start(); } catch {}
        }
      }, delayMs);
    };

    rec.onend = () => {
      if (!isVoiceActiveRef.current && wakeRecRef.current === rec) {
        scheduleRestart(180);
      }
    };
    wakeRecRef.current = rec;
    rec.onstart = () => { wakeActiveRef.current = true; };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        wakeActiveRef.current = false;
      } else if (!isVoiceActiveRef.current && wakeRecRef.current === rec) {
        scheduleRestart(350);
      }
    };
    try { rec.start(); } catch { wakeActiveRef.current = false; }
    setVoiceState('standby');
  }, [startVoiceMode]);

  const stopVoiceMode = useCallback(() => {
    isVoiceActiveRef.current = false;
    setIsVoiceActive(false);
    stopAllSpeechAndInvalidate(true);
    releaseMicCapture();
    setVoiceState('standby');
  }, [releaseMicCapture, stopAllSpeechAndInvalidate]);

  useEffect(() => {
    // Voice activates ONLY when the user explicitly clicks the AURA Orb (no "Hi AURA" background wake listening)
    const unlockOnce = () => {
      unlockAudioPlayback();
      window.removeEventListener('pointerdown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      stopAllAuraSpeechSync();
      clearPlaybackTimers();
      releaseMicCapture();
      if (wakeRecRef.current) { try { wakeRecRef.current.onend = null; wakeRecRef.current.abort(); } catch {} }
      if (wsRef.current) { try { wsRef.current.close(); wsRef.current = null; } catch {} }
    };
  }, [releaseMicCapture, unlockAudioPlayback]);

  const toggleScreenWatch = async () => {
    if (isScreenActive) {
      if (screenStreamRef.current) screenStreamRef.current.getTracks().forEach(t => t.stop());
      screenStreamRef.current = null;
      screenVideoRef.current = null;
      setIsScreenActive(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenStreamRef.current = stream;
      const video = document.createElement('video');
      video.muted = true;
      video.srcObject = stream;
      await video.play();
      screenVideoRef.current = video;
      setIsScreenActive(true);
      stream.getVideoTracks()[0].onended = () => { screenStreamRef.current = null; setIsScreenActive(false); };
    } catch (err) {
      setErrorMessage(err.message || 'Screen sharing permission declined.');
    }
  };

  const handleTextDialogue = async () => {
    const q = textFallback.trim();
    if (!q) return;
    unlockAudioPlayback();
    setTextFallback('');
    await sendTurnPayload({ text: q, source: 'text' });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: 'var(--bg-secondary)', overflowY: 'auto', padding: '16px', gap: '12px', alignItems: 'center' }}>
      {/* ChatGPT-Style Blue Cloud Orb (Tap to Talk / Tap to Stop) */}
      <AuraBlueCloudOrb
        voiceState={voiceState}
        audioLevel={audioLevel}
        onClick={() => (isVoiceActive ? stopVoiceMode() : startVoiceMode(null))}
      />

      {/* Voice Language Selector: Auto | English | Hinglish | Hindi */}
      <div style={{ display: 'flex', gap: '4px', padding: '3px', borderRadius: '18px', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)' }}>
        {[
          { id: 'auto', label: 'Auto' },
          { id: 'english', label: 'English' },
          { id: 'hinglish', label: 'Hinglish' },
          { id: 'hindi', label: 'हिन्दी' }
        ].map((opt) => {
          const active = preferredLanguage === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPreferredLanguage(opt.id)}
              style={{
                padding: '4px 10px',
                borderRadius: '14px',
                border: 'none',
                backgroundColor: active ? '#2563eb' : 'transparent',
                color: active ? '#fff' : 'var(--text-secondary)',
                fontSize: '0.72rem',
                fontWeight: active ? 700 : 500,
                cursor: 'pointer'
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Minimal Single-Line Status Indicator */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '5px 14px', borderRadius: '20px', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', fontSize: '0.76rem', fontWeight: 600, color: 'var(--text-primary)' }}>
        <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: voiceState === 'hearing' ? '#ef4444' : voiceState === 'speaking' ? '#2563eb' : voiceState === 'standby' ? '#f59e0b' : '#3b82f6' }} />
        <span>
          {voiceState === 'standby' && 'Tap orb or wave button to talk to AURA'}
          {voiceState === 'listening' && 'Listening...'}
          {voiceState === 'hearing' && 'Hearing you...'}
          {voiceState === 'thinking' && 'Thinking...'}
          {voiceState === 'speaking' && 'Speaking...'}
          {voiceState === 'error' && 'Voice error'}
        </span>
      </div>

      {iiaBadge && (
        <div style={{ fontSize: '0.72rem', padding: '4px 10px', borderRadius: '12px', backgroundColor: iiaBadge.aligned ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.15)', color: iiaBadge.aligned ? '#10b981' : '#f59e0b', fontWeight: 600 }}>
          IIA Alignment: {iiaBadge.score}% {iiaBadge.ds.length ? `• AST: ${iiaBadge.ds.join(', ')}` : ''}
        </div>
      )}

      {voicePenaltyBanner && (
        <div style={{ fontSize: '0.7rem', padding: '3px 10px', borderRadius: '12px', backgroundColor: 'var(--badge-error-bg)', border: '1px solid var(--badge-error-border)', color: 'var(--badge-error-text)', fontWeight: 700 }}>
          {voicePenaltyBanner}
        </div>
      )}

      {errorMessage && (
        <div style={{ padding: '8px 12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--badge-error-bg)', color: 'var(--badge-error-text)', fontSize: '0.75rem', maxWidth: '340px', width: '100%', textAlign: 'center' }}>
          {errorMessage}
        </div>
      )}

      {/* Minimal Action Pills (Send early / Stop / See My Screen) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', width: '100%', maxWidth: '340px' }}>
        {voiceState === 'hearing' && (
          <button
            onClick={() => finishSegmentRef.current && finishSegmentRef.current()}
            style={{
              padding: '6px 14px',
              fontSize: '0.75rem',
              fontWeight: 700,
              backgroundColor: '#ef4444',
              color: '#fff',
              border: 'none',
              borderRadius: '20px',
              cursor: 'pointer'
            }}
          >
            Send Now
          </button>
        )}
        {isVoiceActive && (
          <button
            onClick={stopVoiceMode}
            style={{
              padding: '6px 14px',
              fontSize: '0.75rem',
              fontWeight: 600,
              backgroundColor: 'var(--bg-tertiary)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: '20px',
              cursor: 'pointer'
            }}
          >
            Stop
          </button>
        )}
        {isScreenActive && (
          <button
            onClick={() => {
              unlockAudioPlayback();
              sendTurnPayload({ text: 'See my screen and tell me if my code is right.', source: 'text' });
            }}
            style={{
              padding: '6px 12px',
              fontSize: '0.74rem',
              fontWeight: 600,
              backgroundColor: '#2563eb',
              color: '#fff',
              border: 'none',
              borderRadius: '20px',
              cursor: 'pointer'
            }}
          >
            Check Screen Now
          </button>
        )}

        <button
          onClick={toggleScreenWatch}
          style={{
            padding: '6px 12px',
            fontSize: '0.74rem',
            fontWeight: 600,
            borderRadius: '18px',
            border: `1px solid ${isScreenActive ? '#2563eb' : 'var(--border-color)'}`,
            backgroundColor: isScreenActive ? 'rgba(37, 99, 235, 0.14)' : 'var(--bg-tertiary)',
            color: isScreenActive ? '#60a5fa' : 'var(--text-secondary)',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect>
            <line x1="8" y1="21" x2="16" y2="21"></line>
            <line x1="12" y1="17" x2="12" y2="21"></line>
          </svg>
          <span>{isScreenActive ? 'Watching Screen' : 'See My Screen'}</span>
        </button>
      </div>

      {transcript && (
        <div style={{ width: '100%', maxWidth: '340px', padding: '10px 12px', backgroundColor: 'var(--bg-tertiary)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)', fontSize: '0.8rem' }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '3px' }}>You said:</div>
          <div style={{ color: 'var(--text-primary)', fontStyle: 'italic' }}>"{transcript}"</div>
        </div>
      )}

      {replyText && (
        <div style={{ width: '100%', maxWidth: '340px', padding: '12px 14px', backgroundColor: 'var(--bg-primary)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', fontSize: '0.82rem', lineHeight: 1.5, color: 'var(--text-primary)' }}>
          <div style={{ fontSize: '0.72rem', color: '#60a5fa', fontWeight: 700, marginBottom: '6px' }}>AURA</div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{replyText}</div>
        </div>
      )}

      {/* Bottom Input + ChatGPT Blue Waveform Circle Button */}
      <div style={{ width: '100%', maxWidth: '340px', marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <input
          type="text"
          value={textFallback}
          onChange={(e) => setTextFallback(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleTextDialogue()}
          placeholder="Ask in English, Hinglish, or Hindi..."
          style={{
            flex: 1,
            padding: '8px 12px',
            backgroundColor: 'var(--bg-tertiary)',
            border: '1px solid var(--border-color)',
            borderRadius: '20px',
            fontSize: '0.78rem',
            color: 'var(--text-primary)',
            outline: 'none'
          }}
        />
        {textFallback.trim() ? (
          <button
            onClick={handleTextDialogue}
            style={{
              padding: '8px 14px',
              backgroundColor: '#2563eb',
              color: '#fff',
              border: 'none',
              borderRadius: '20px',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
          >
            Send
          </button>
        ) : (
          <VoiceWaveButton
            size={36}
            isActive={isVoiceActive}
            onClick={() => (isVoiceActive ? stopVoiceMode() : startVoiceMode(null))}
          />
        )}
      </div>
    </div>
  );
}
