import React, { useState, useRef, useEffect, useCallback } from 'react';
import ChatGPTVoiceOrb from './ChatGPTVoiceOrb';
import { useAuth, getUserFirstName } from '../../hooks/useAuth';

export default function AiVoicePane({
  problemSlug,
  language = 'JAVA',
  code = '',
  executionState
}) {
  const { user } = useAuth();
  const currentUserId = user?.userId || 'guest_user';
  const currentUserFirstName = getUserFirstName(user);
  const prevUserKeyRef = useRef(`${currentUserId}:${currentUserFirstName}`);

  const [voiceState, setVoiceState] = useState('standby'); // 'standby' | 'listening' | 'hearing' | 'thinking' | 'speaking' | 'error'
  const [isCallLive, setIsCallLive] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [transcript, setTranscript] = useState('');
  const [replyText, setReplyText] = useState('');
  const [iiaBadge, setIiaBadge] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [textFallback, setTextFallback] = useState('');
  const [isScreenActive, setIsScreenActive] = useState(false);

  const wsRef = useRef(null);
  const wakeRecRef = useRef(null);
  const wakeActiveRef = useRef(false);
  const [wakeArmed, setWakeArmed] = useState(false);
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
  const audioQueueRef = useRef([]);
  const audioElRef = useRef(null);
  const pulseRef = useRef(null);
  const resumeTimerRef = useRef(null);
  const isCallLiveRef = useRef(false);
  const isMutedRef = useRef(false);
  const activeTurnRef = useRef(0);
  const screenStreamRef = useRef(null);
  const screenVideoRef = useRef(null);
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

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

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

  const interruptAiSpeech = useCallback((notifyServer = true) => {
    audioQueueRef.current = [];
    isPlayingRef.current = false;
    if (pulseRef.current) {
      clearInterval(pulseRef.current);
      pulseRef.current = null;
    }
    if (window.speechSynthesis) try { window.speechSynthesis.cancel(); } catch {}
    if (audioElRef.current) {
      try { audioElRef.current.pause(); audioElRef.current.src = ''; } catch {}
      audioElRef.current = null;
    }
    if (notifyServer && wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'barge_in' }));
    }
    setAudioLevel(0);
    setVoiceState(isCallLiveRef.current ? 'listening' : 'standby');
  }, []);

  const playNextInQueue = useCallback(() => {
    if (isPlayingRef.current) return;
    const next = audioQueueRef.current.shift();
    if (!next) {
      if (pulseRef.current) { clearInterval(pulseRef.current); pulseRef.current = null; }
      setAudioLevel(0);
      if (resumeTimerRef.current) clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = setTimeout(() => {
        isPlayingRef.current = false;
        isThinkingRef.current = false;
        setVoiceState(isCallLiveRef.current ? 'listening' : 'standby');
      }, 450);
      return;
    }

    isPlayingRef.current = true;
    setVoiceState('speaking');
    if (pulseRef.current) clearInterval(pulseRef.current);
    let phase = 0;
    pulseRef.current = setInterval(() => {
      phase += 0.25;
      setAudioLevel(Math.round(35 + Math.sin(phase) * 28 + Math.random() * 14));
    }, 75);

    const finishChunk = () => {
      isPlayingRef.current = false;
      playNextInQueue();
    };

    if (next.audioBase64) {
      const audio = new Audio(`data:${next.mimeType};base64,${next.audioBase64}`);
      audio.playbackRate = 1.12;
      audioElRef.current = audio;
      audio.onended = finishChunk;
      audio.onerror = finishChunk;
      audio.play().catch(finishChunk);
    } else if (next.text && window.speechSynthesis) {
      const cleanSpeech = next.text.replace(/[*_`#>]/g, '').replace(/\$/g, '');
      const utter = new SpeechSynthesisUtterance(cleanSpeech);
      const voices = window.speechSynthesis.getVoices();
      const hasHindi = /[\u0900-\u097F]/.test(cleanSpeech);
      utter.lang = hasHindi ? 'hi-IN' : 'en-IN';
      const preferred = hasHindi
        ? (voices.find(v => /hi-IN|Hindi|Swara|Hemant|Kalpana|Google हिन्दी/i.test(v.name + ' ' + v.lang)) || voices[0])
        : (voices.find(v => /en-IN|India|Neerja|Ravi|Google.*English/i.test(v.name + ' ' + v.lang)) || voices[0]);
      if (preferred) utter.voice = preferred;
      utter.rate = 1.14;
      utter.onend = finishChunk;
      utter.onerror = finishChunk;
      window.speechSynthesis.speak(utter);
    } else {
      finishChunk();
    }
  }, []);

  const ensureWebSocket = useCallback(() => {
    return new Promise((resolve, reject) => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        return resolve(wsRef.current);
      }
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/aura-live`);
      wsRef.current = ws;

      ws.onopen = () => resolve(ws);
      ws.onerror = () => reject(new Error('Failed to connect to AURA live server.'));
      ws.onmessage = (event) => {
        let msg;
        try { msg = JSON.parse(event.data); } catch { return; }

        if (msg.type === 'transcript') {
          setTranscript(msg.text || '');
        } else if (msg.type === 'request_screen_snapshot') {
          // On-demand screen capture ONLY when user explicitly asks AURA to look at screen/code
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
            screenImageBase64: frame
          }));
        } else if (msg.type === 'iia_update' && msg.iia) {
          setIiaBadge({
            aligned: msg.iia.aligned,
            score: msg.iia.alignmentScore,
            ds: msg.iia.astMetrics?.dataStructuresDetected || []
          });
        } else if (msg.type === 'silence_ignored') {
          isThinkingRef.current = false;
          setVoiceState(isCallLiveRef.current ? 'listening' : 'standby');
        } else if (msg.type === 'ai_meta') {
          activeTurnRef.current = msg.turnId;
          setReplyText('');
        } else if (msg.type === 'ai_text_delta' && msg.turnId === activeTurnRef.current) {
          setReplyText((prev) => prev + msg.delta);
        } else if (msg.type === 'ai_sentence' && msg.turnId === activeTurnRef.current) {
          audioQueueRef.current.push({
            text: msg.text,
            audioBase64: msg.audioBase64 || null,
            mimeType: msg.mimeType || 'audio/mpeg'
          });
          playNextInQueue();
        } else if (msg.type === 'ai_turn_done' && msg.turnId === activeTurnRef.current) {
          if (msg.fullText) setReplyText(msg.fullText);
        } else if (msg.type === 'error') {
          isThinkingRef.current = false;
          setErrorMessage(msg.error);
          setVoiceState(isCallLiveRef.current ? 'listening' : 'error');
        }
      };
    });
  }, [playNextInQueue]);

  useEffect(() => {
    const nextUserKey = `${currentUserId}:${currentUserFirstName}`;
    if (prevUserKeyRef.current === nextUserKey) return;
    prevUserKeyRef.current = nextUserKey;

    activeTurnRef.current += 1;
    isThinkingRef.current = false;
    interruptAiSpeech(false);
    setTranscript('');
    setReplyText('');
    setIiaBadge(null);
    setErrorMessage(null);
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'reset_call' }));
    }
  }, [currentUserId, currentUserFirstName, interruptAiSpeech]);

  const sendTurnPayload = useCallback(async ({ text = '', audioBlob = null, mimeType = 'audio/webm' }) => {
    try {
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
        screenAvailable: !!screenStreamRef.current
      }));
    } catch (err) {
      isThinkingRef.current = false;
      setErrorMessage(err.message);
      setVoiceState(isCallLiveRef.current ? 'listening' : 'error');
    }
  }, [captureScreenFrame, ensureWebSocket]);

  const startLiveVadCall = useCallback(async (initialGreetingText = null) => {
    try {
      if (wakeRecRef.current) {
        try { wakeRecRef.current.onend = null; wakeRecRef.current.abort(); } catch {}
        wakeRecRef.current = null;
      }
      await ensureWebSocket();

      if (!streamRef.current) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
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

      isCallLiveRef.current = true;
      setIsCallLive(true);
      setVoiceState('listening');

      if (initialGreetingText) {
        sendTurnPayload({ text: initialGreetingText });
      }

      const chosenMime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm';
      const data = new Uint8Array(analyserRef.current.frequencyBinCount);
      let noiseFloor = 10;

      const finishSegment = () => {
        if (!isRecordingSpeechRef.current) return;
        isRecordingSpeechRef.current = false;
        if (recorderRef.current && recorderRef.current.state !== 'inactive') {
          recorderRef.current.stop();
        }
      };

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
          if (duration >= 450 && blob.size > 1500 && isCallLiveRef.current) {
            sendTurnPayload({ audioBlob: blob, mimeType: chosenMime });
          } else if (isCallLiveRef.current && !isPlayingRef.current && !isThinkingRef.current) {
            setVoiceState('listening');
          }
        };
        rec.start();
      };

      const loop = () => {
        if (!analyserRef.current || !isCallLiveRef.current) return;
        analyserRef.current.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        const level = Math.min(100, Math.round((avg / 90) * 100));

        if (!isPlayingRef.current && !isMutedRef.current) {
          setAudioLevel(level);
        }

        // Completely ignore mic input while AURA is speaking or thinking (no self-hearing echo!)
        if (!isPlayingRef.current && !isThinkingRef.current && !isMutedRef.current) {
          const speechThresh = Math.max(18, noiseFloor + 9);
          const now = Date.now();
          if (avg > speechThresh) {
            lastVoiceAtRef.current = now;
            if (!isRecordingSpeechRef.current) startSegment();
          } else {
            if (!isRecordingSpeechRef.current) {
              noiseFloor = noiseFloor * 0.96 + avg * 0.04;
            } else if (now - lastVoiceAtRef.current > 1650) {
              // 1.65s of silence -> user finished full English/Hindi/Hinglish sentence!
              finishSegment();
            }
          }
        }
        animFrameRef.current = requestAnimationFrame(loop);
      };
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = requestAnimationFrame(loop);
    } catch (err) {
      setVoiceState('error');
      setErrorMessage(err.message || 'Microphone access is required for AURA voice.');
    }
  }, [ensureWebSocket, sendTurnPayload]);

  const startWakeStandby = useCallback(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR || isCallLiveRef.current) return;
    if (wakeRecRef.current) {
      try { wakeRecRef.current.onend = null; wakeRecRef.current.abort(); } catch {}
    }

    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-IN';
    rec.onresult = (ev) => {
      if (isCallLiveRef.current) return;
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const text = (ev.results[i][0]?.transcript || '').trim();
        const match = text.match(/\b(?:hi|hey|hello|ok|okay)?\s*(?:aura|ara|ora)\b[,:\s]*(.*)/i);
        if (match) {
          const trailing = (match[1] || '').trim();
          startLiveVadCall(trailing || 'Hi AURA');
          return;
        }
      }
    };
    rec.onend = () => {
      if (!isCallLiveRef.current && wakeRecRef.current) {
        try { rec.start(); } catch {}
      }
    };
    wakeRecRef.current = rec;
    rec.onstart = () => { wakeActiveRef.current = true; setWakeArmed(true); };
    rec.onerror = () => { wakeActiveRef.current = false; setWakeArmed(false); };
    try { rec.start(); } catch { wakeActiveRef.current = false; setWakeArmed(false); }
    setVoiceState('standby');
  }, [startLiveVadCall]);

  const stopLiveCall = useCallback(() => {
    isCallLiveRef.current = false;
    isRecordingSpeechRef.current = false;
    isThinkingRef.current = false;
    setIsCallLive(false);
    interruptAiSpeech(true);

    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      try { recorderRef.current.stop(); } catch {}
    }
    if (animFrameRef.current) { cancelAnimationFrame(animFrameRef.current); animFrameRef.current = null; }
    if (streamRef.current) { streamRef.current.getTracks().forEach(t => t.stop()); streamRef.current = null; }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
    startWakeStandby();
  }, [interruptAiSpeech, startWakeStandby]);

  // Auto-arm "Hi AURA" wake listening on mount without forcing a button click
  useEffect(() => {
    startWakeStandby();
    const unlockOnce = () => {
      if (!isCallLiveRef.current && !wakeActiveRef.current) startWakeStandby();
      window.removeEventListener('pointerdown', unlockOnce);
    };
    window.addEventListener('pointerdown', unlockOnce);
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      if (wakeRecRef.current) { try { wakeRecRef.current.onend = null; wakeRecRef.current.abort(); } catch {} }
      if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
      if (wsRef.current) try { wsRef.current.close(); } catch {}
    };
  }, [startWakeStandby]);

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
    setTextFallback('');
    await sendTurnPayload({ text: q });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', backgroundColor: 'var(--bg-secondary)', overflowY: 'auto', padding: '16px', gap: '12px', alignItems: 'center' }}>
      <div style={{ width: '100%', maxWidth: '340px' }}>
        <ChatGPTVoiceOrb
          isCallActive={isCallLive || voiceState === 'speaking'}
          isCalling={voiceState === 'thinking'}
          isMuted={isMuted}
          audioLevel={audioLevel}
          friendProfile={{ fullName: 'AURA Socratic Partner', avatar: null }}
          callingLabel="Thinking..."
          callingButtonText="Thinking..."
          onToggleMute={() => setIsMuted(m => !m)}
          onEndCall={stopLiveCall}
          onStartCall={() => startLiveVadCall(null)}
        />
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 14px', borderRadius: '20px', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)' }}>
        <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: voiceState === 'hearing' ? '#ef4444' : voiceState === 'speaking' ? '#10b981' : voiceState === 'standby' ? '#f59e0b' : 'var(--accent-color)' }} />
        <span>
          {voiceState === 'standby' && 'Say "Hi AURA" anytime (auto-listening)...'}
          {voiceState === 'listening' && (isMuted ? 'Muted' : 'Listening (English / Hindi / Hinglish)...')}
          {voiceState === 'hearing' && 'Hearing your full sentence...'}
          {voiceState === 'thinking' && 'AURA is checking code & thinking...'}
          {voiceState === 'speaking' && 'AURA speaking...'}
          {voiceState === 'error' && 'Voice error'}
        </span>
      </div>

      {iiaBadge && (
        <div style={{ fontSize: '0.72rem', padding: '4px 10px', borderRadius: '12px', backgroundColor: iiaBadge.aligned ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.15)', color: iiaBadge.aligned ? '#10b981' : '#f59e0b', fontWeight: 600 }}>
          IIA Alignment: {iiaBadge.score}% {iiaBadge.ds.length ? `• AST: ${iiaBadge.ds.join(', ')}` : ''}
        </div>
      )}

      {errorMessage && (
        <div style={{ padding: '8px 12px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--badge-error-bg)', color: 'var(--badge-error-text)', fontSize: '0.75rem', maxWidth: '340px', width: '100%', textAlign: 'center' }}>
          {errorMessage}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', justifyContent: 'center', width: '100%', maxWidth: '340px' }}>
        {!isCallLive && !wakeArmed && (
          <button
            onClick={startWakeStandby}
            style={{
              padding: '7px 14px',
              fontSize: '0.76rem',
              fontWeight: 600,
              backgroundColor: 'var(--accent-color)',
              color: 'var(--accent-text)',
              border: 'none',
              borderRadius: '20px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
              <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
              <line x1="12" y1="19" x2="12" y2="23"></line>
              <line x1="8" y1="23" x2="16" y2="23"></line>
            </svg>
            <span>Arm Mic ("Hi AURA")</span>
          </button>
        )}
        {isCallLive && (
          <button
            onClick={() => interruptAiSpeech(true)}
            style={{
              padding: '7px 12px',
              fontSize: '0.76rem',
              fontWeight: 600,
              backgroundColor: 'var(--bg-tertiary)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: '20px',
              cursor: 'pointer'
            }}
          >
            Stop Speaking
          </button>
        )}

        <button
          onClick={toggleScreenWatch}
          style={{
            padding: '6px 12px',
            fontSize: '0.74rem',
            fontWeight: 600,
            borderRadius: '18px',
            border: `1px solid ${isScreenActive ? 'var(--accent-color)' : 'var(--border-color)'}`,
            backgroundColor: isScreenActive ? 'var(--accent-light)' : 'var(--bg-tertiary)',
            color: isScreenActive ? 'var(--accent-color)' : 'var(--text-secondary)',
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
          <div style={{ fontSize: '0.72rem', color: 'var(--accent-color)', fontWeight: 700, marginBottom: '6px' }}>AURA Socratic Partner</div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{replyText}</div>
        </div>
      )}

      <div style={{ width: '100%', maxWidth: '340px', marginTop: 'auto', paddingTop: '8px', borderTop: '1px solid var(--border-color)', display: 'flex', gap: '6px' }}>
        <input type="text" value={textFallback} onChange={(e) => setTextFallback(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleTextDialogue()} placeholder="Or type in English / Hindi / Hinglish..." style={{ flex: 1, padding: '6px 10px', backgroundColor: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', fontSize: '0.78rem', color: 'var(--text-primary)', outline: 'none' }} />
        <button onClick={handleTextDialogue} disabled={!textFallback.trim()} style={{ padding: '6px 12px', backgroundColor: 'var(--accent-color)', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)', fontSize: '0.78rem', fontWeight: 600, cursor: textFallback.trim() ? 'pointer' : 'not-allowed', opacity: textFallback.trim() ? 1 : 0.6 }}>
          Send
        </button>
      </div>
    </div>
  );
}
