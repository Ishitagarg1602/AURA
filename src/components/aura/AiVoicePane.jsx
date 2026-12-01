import React, { useState, useRef, useEffect, useCallback } from 'react';
import ChatGPTVoiceOrb from './ChatGPTVoiceOrb';

export default function AiVoicePane({
  problemSlug,
  language = 'JAVA',
  code = '',
  executionState
}) {
  const [voiceState, setVoiceState] = useState('idle'); // 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'error'
  const [audioLevel, setAudioLevel] = useState(0); // 0 to 100
  const [transcript, setTranscript] = useState('');
  const [replyText, setReplyText] = useState('');
  const [errorMessage, setErrorMessage] = useState(null);
  const [textFallback, setTextFallback] = useState('');
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  // Audio references
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animFrameRef = useRef(null);
  const streamRef = useRef(null);
  const audioElementRef = useRef(null);
  const speakingPulseIntervalRef = useRef(null);

  // Clean up all audio resources on unmount
  useEffect(() => {
    return () => {
      cleanupAudio();
    };
  }, []);

  const cleanupAudio = () => {
    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }
    if (speakingPulseIntervalRef.current) {
      clearInterval(speakingPulseIntervalRef.current);
      speakingPulseIntervalRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      try {
        audioContextRef.current.close();
      } catch (e) {}
      audioContextRef.current = null;
    }
    if (audioElementRef.current) {
      audioElementRef.current.pause();
      audioElementRef.current = null;
    }
    setAudioLevel(0);
  };

  // Extract compiler error from executionState
  const getCompilerError = () => {
    if (!executionState) return '';
    return executionState.compilerOutput || executionState.error || '';
  };

  // Start microphone and real-time audio analysis
  const startListening = async () => {
    try {
      cleanupAudio();
      setErrorMessage(null);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone audio is not supported in this browser.');
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      // Set up AudioContext + AnalyserNode for audio-reactive orb animation
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      const audioCtx = new AudioContextClass();
      audioContextRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      // Loop to compute normalized audio level (0 - 100)
      const updateLevel = () => {
        if (!analyserRef.current) return;
        analyserRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        const normalized = Math.min(100, Math.round((avg / 128) * 100));
        setAudioLevel(normalized);

        animFrameRef.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();

      // Set up MediaRecorder
      let chosenMime = 'audio/webm';
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
        chosenMime = 'audio/webm;codecs=opus';
      }

      const mediaRecorder = new MediaRecorder(stream, { mimeType: chosenMime });
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: chosenMime });
        await processRecordedAudio(audioBlob, chosenMime);
      };

      mediaRecorder.start(100);
      setVoiceState('listening');
    } catch (err) {
      console.error('[AiVoicePane] Microphone error:', err);
      setVoiceState('error');
      setErrorMessage(err.message || 'Microphone permission denied or audio device not found.');
      cleanupAudio();
    }
  };

  // Stop recording and trigger dialogue processing
  const stopListening = () => {
    if (voiceState !== 'listening') return;
    setVoiceState('transcribing');

    if (animFrameRef.current) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setAudioLevel(0);
  };

  // Process recorded audio via POST /api/voice/dialogue
  const processRecordedAudio = async (audioBlob, mimeType) => {
    try {
      setVoiceState('thinking');

      // Convert audio blob to base64
      const reader = new FileReader();
      const base64Promise = new Promise((resolve, reject) => {
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(audioBlob);
      });
      const base64Data = await base64Promise;

      const res = await fetch('/api/voice/dialogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemSlug: problemSlug || 'two-sum',
          language: language || 'JAVA',
          code: code || '',
          errorMessage: getCompilerError(),
          audioData: base64Data,
          mimeType
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Voice dialogue service failed.');
      }

      setTranscript(data.transcript || 'Audio recognized');
      setReplyText(data.replyText || '');

      // Play synthesized TTS response if audio returned
      if (data.audioBase64) {
        playAiSpeech(data.audioBase64, data.mimeType || 'audio/wav');
      } else {
        setVoiceState('idle');
      }
    } catch (err) {
      console.error('[AiVoicePane] Dialogue error:', err);
      setVoiceState('error');
      setErrorMessage(err.message || 'Error processing AI voice dialogue.');
      cleanupAudio();
    }
  };

  // Alternative query via text input for silent environments
  const handleTextDialogue = async () => {
    const query = textFallback.trim();
    if (!query || voiceState === 'thinking') return;

    try {
      cleanupAudio();
      setVoiceState('thinking');
      setErrorMessage(null);
      setTextFallback('');
      setTranscript(query);

      const res = await fetch('/api/voice/dialogue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problemSlug: problemSlug || 'two-sum',
          language: language || 'JAVA',
          code: code || '',
          errorMessage: getCompilerError(),
          textQuery: query
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Voice dialogue service failed.');
      }

      setTranscript(data.transcript || query);
      setReplyText(data.replyText || '');

      if (data.audioBase64) {
        playAiSpeech(data.audioBase64, data.mimeType || 'audio/wav');
      } else {
        setVoiceState('idle');
      }
    } catch (err) {
      console.error('[AiVoicePane] Text dialogue error:', err);
      setVoiceState('error');
      setErrorMessage(err.message || 'Error communicating with AI voice service.');
    }
  };

  // Play audio and animate orb during speech
  const playAiSpeech = (audioBase64, mimeType = 'audio/wav') => {
    try {
      if (audioElementRef.current) {
        audioElementRef.current.pause();
      }

      const audioSrc = `data:${mimeType};base64,${audioBase64}`;
      const audio = new Audio(audioSrc);
      audioElementRef.current = audio;

      setVoiceState('speaking');
      setIsPlayingAudio(true);

      // Animate orb rhythmically during AI speaking playback
      let phase = 0;
      if (speakingPulseIntervalRef.current) clearInterval(speakingPulseIntervalRef.current);
      speakingPulseIntervalRef.current = setInterval(() => {
        phase += 0.2;
        const simulatedPulse = Math.round(35 + Math.sin(phase) * 30 + Math.random() * 15);
        setAudioLevel(simulatedPulse);
      }, 80);

      audio.onended = () => {
        if (speakingPulseIntervalRef.current) {
          clearInterval(speakingPulseIntervalRef.current);
          speakingPulseIntervalRef.current = null;
        }
        setAudioLevel(0);
        setIsPlayingAudio(false);
        setVoiceState('idle');
      };

      audio.onerror = (e) => {
        console.warn('[AiVoicePane] Audio playback ended or failed:', e);
        if (speakingPulseIntervalRef.current) {
          clearInterval(speakingPulseIntervalRef.current);
          speakingPulseIntervalRef.current = null;
        }
        setAudioLevel(0);
        setIsPlayingAudio(false);
        setVoiceState('idle');
      };

      audio.play().catch((err) => {
        console.warn('[AiVoicePane] Autoplay prevented:', err);
        setIsPlayingAudio(false);
        setVoiceState('idle');
      });
    } catch (e) {
      console.warn('[AiVoicePane] Play speech error:', e);
      setVoiceState('idle');
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        backgroundColor: 'var(--bg-secondary)',
        overflowY: 'auto',
        padding: '16px',
        gap: '16px',
        alignItems: 'center'
      }}
    >
      {/* Animated Orb Container */}
      <div style={{ width: '100%', maxWidth: '340px' }}>
        <ChatGPTVoiceOrb
          isCallActive={voiceState === 'listening' || voiceState === 'speaking'}
          isCalling={voiceState === 'thinking' || voiceState === 'transcribing'}
          isMuted={false}
          audioLevel={audioLevel}
          friendProfile={{ fullName: 'AURA Socratic AI', avatar: null }}
          onToggleMute={() => {}}
          onEndCall={stopListening}
          onStartCall={startListening}
        />
      </div>

      {/* Voice Status Pill */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 14px',
          borderRadius: '20px',
          backgroundColor: 'var(--bg-tertiary)',
          border: '1px solid var(--border-color)',
          fontSize: '0.8rem',
          fontWeight: 600,
          color: 'var(--text-primary)'
        }}
      >
        <span
          style={{
            width: '8px',
            height: '8px',
            borderRadius: '50%',
            backgroundColor:
              voiceState === 'listening'
                ? '#ef4444'
                : voiceState === 'speaking'
                ? '#10b981'
                : voiceState === 'thinking' || voiceState === 'transcribing'
                ? '#6366f1'
                : 'var(--text-muted)',
            boxShadow:
              voiceState === 'listening'
                ? '0 0 8px rgba(239, 68, 68, 0.7)'
                : voiceState === 'speaking'
                ? '0 0 8px rgba(16, 185, 129, 0.7)'
                : 'none'
          }}
        />
        <span>
          {voiceState === 'idle' && 'Tap below to speak'}
          {voiceState === 'listening' && 'Listening to your question...'}
          {voiceState === 'transcribing' && 'Transcribing audio...'}
          {voiceState === 'thinking' && 'AURA AI is thinking...'}
          {voiceState === 'speaking' && 'Speaking Socratic guidance...'}
          {voiceState === 'error' && 'Voice error'}
        </span>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div
          style={{
            padding: '8px 12px',
            borderRadius: 'var(--radius-sm)',
            backgroundColor: 'var(--badge-error-bg)',
            border: '1px solid var(--badge-error-border)',
            color: 'var(--badge-error-text)',
            fontSize: '0.75rem',
            maxWidth: '340px',
            width: '100%',
            textAlign: 'center'
          }}
        >
          {errorMessage}
        </div>
      )}

      {/* Microphone Primary Control Buttons */}
      <div style={{ display: 'flex', gap: '10px' }}>
        {voiceState === 'idle' || voiceState === 'error' ? (
          <button
            onClick={startListening}
            style={{
              padding: '10px 22px',
              fontSize: '0.85rem',
              fontWeight: 700,
              backgroundColor: 'var(--accent-color)',
              color: '#ffffff',
              border: 'none',
              borderRadius: '24px',
              cursor: 'pointer',
              boxShadow: 'var(--aura-glow)',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span>🎙️</span>
            <span>Tap to Speak</span>
          </button>
        ) : voiceState === 'listening' ? (
          <button
            onClick={stopListening}
            style={{
              padding: '10px 22px',
              fontSize: '0.85rem',
              fontWeight: 700,
              backgroundColor: '#ef4444',
              color: '#ffffff',
              border: 'none',
              borderRadius: '24px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 0 15px rgba(239, 68, 68, 0.5)'
            }}
          >
            <span>⏹️</span>
            <span>Stop & Send</span>
          </button>
        ) : (
          <button
            onClick={cleanupAudio}
            style={{
              padding: '8px 18px',
              fontSize: '0.8rem',
              fontWeight: 600,
              backgroundColor: 'var(--bg-tertiary)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '24px',
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>
        )}
      </div>

      {/* Recognized User Transcript Card */}
      {transcript && (
        <div
          style={{
            width: '100%',
            maxWidth: '340px',
            padding: '10px 12px',
            backgroundColor: 'var(--bg-tertiary)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-color)',
            fontSize: '0.8rem'
          }}
        >
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '3px' }}>
            You asked:
          </div>
          <div style={{ color: 'var(--text-primary)', fontStyle: 'italic' }}>
            "{transcript}"
          </div>
        </div>
      )}

      {/* AI Voice Guidance Response Card */}
      {replyText && (
        <div
          style={{
            width: '100%',
            maxWidth: '340px',
            padding: '12px 14px',
            backgroundColor: 'var(--bg-primary)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-color)',
            fontSize: '0.82rem',
            lineHeight: 1.5,
            color: 'var(--text-primary)'
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '6px',
              fontSize: '0.72rem',
              color: 'var(--accent-color)',
              fontWeight: 700
            }}
          >
            <span>🤖 AURA Socratic AI</span>
            {isPlayingAudio && <span style={{ color: '#10b981' }}>🔊 Playing</span>}
          </div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{replyText}</div>
        </div>
      )}

      {/* Text Alternative for Environments Without Microphone */}
      <div
        style={{
          width: '100%',
          maxWidth: '340px',
          marginTop: 'auto',
          paddingTop: '10px',
          borderTop: '1px solid var(--border-color)',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px'
        }}
      >
        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
          Or type a question to speak with AI:
        </span>
        <div style={{ display: 'flex', gap: '6px' }}>
          <input
            type="text"
            value={textFallback}
            onChange={(e) => setTextFallback(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleTextDialogue()}
            placeholder="E.g., How should I handle duplicate numbers?"
            disabled={voiceState === 'thinking'}
            style={{
              flex: 1,
              padding: '6px 10px',
              backgroundColor: 'var(--bg-tertiary)',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-sm)',
              fontSize: '0.78rem',
              color: 'var(--text-primary)',
              outline: 'none'
            }}
          />
          <button
            onClick={handleTextDialogue}
            disabled={!textFallback.trim() || voiceState === 'thinking'}
            style={{
              padding: '6px 12px',
              backgroundColor: 'var(--accent-color)',
              color: '#fff',
              border: 'none',
              borderRadius: 'var(--radius-sm)',
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: !textFallback.trim() || voiceState === 'thinking' ? 'not-allowed' : 'pointer',
              opacity: !textFallback.trim() || voiceState === 'thinking' ? 0.6 : 1
            }}
          >
            Ask
          </button>
        </div>
      </div>
    </div>
  );
}
