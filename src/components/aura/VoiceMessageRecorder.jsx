import React, { useState, useRef, useEffect } from 'react';
import { useVoiceRecorder } from '../../hooks/useVoiceRecorder';

export default function VoiceMessageRecorder({
  sessionId,
  senderId,
  senderName,
  receiverId,
  sendViaSocketFn,
  onSentSuccess
}) {
  const {
    isRecording,
    recordingTime,
    audioBlob,
    audioUrl,
    isUploading,
    error: recorderError,
    startRecording,
    stopRecording,
    clearRecording,
    sendVoiceRecording
  } = useVoiceRecorder();

  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const audioPreviewRef = useRef(null);

  // Format MM:SS
  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleTogglePlayPreview = () => {
    if (!audioPreviewRef.current) return;
    if (isPlayingPreview) {
      audioPreviewRef.current.pause();
      setIsPlayingPreview(false);
    } else {
      audioPreviewRef.current.play();
      setIsPlayingPreview(true);
    }
  };

  const handleSend = async () => {
    if (!audioBlob) return;
    const ok = await sendVoiceRecording({
      sessionId,
      senderId,
      senderName,
      receiverId,
      sendViaSocketFn
    });
    if (ok && typeof onSentSuccess === 'function') {
      onSentSuccess();
    }
  };

  return (
    <div
      style={{
        padding: '12px 14px',
        backgroundColor: 'var(--bg-tertiary)',
        borderTop: '1px solid var(--border-color)',
        borderRadius: '0 0 8px 8px'
      }}
    >
      {/* Recording State */}
      {isRecording && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '12px',
                height: '12px',
                borderRadius: '50%',
                backgroundColor: '#ef4444',
                animation: 'pulse-recording 1.2s infinite'
              }}
            />
            <span
              style={{
                fontSize: '0.85rem',
                fontWeight: 700,
                color: '#ef4444',
                fontFamily: 'monospace'
              }}
            >
              Recording: {formatTime(recordingTime)}
            </span>
          </div>

          <button
            onClick={stopRecording}
            style={{
              padding: '6px 14px',
              backgroundColor: '#ef4444',
              color: '#ffffff',
              border: 'none',
              borderRadius: '6px',
              fontSize: '0.8rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span>⏹</span>
            <span>Stop</span>
          </button>
        </div>
      )}

      {/* Preview & Send State */}
      {!isRecording && audioBlob && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 10px',
              backgroundColor: 'var(--bg-secondary)',
              borderRadius: '8px',
              border: '1px solid var(--border-color)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                onClick={handleTogglePlayPreview}
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  backgroundColor: 'var(--accent-color)',
                  color: '#fff',
                  border: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  fontSize: '0.9rem'
                }}
              >
                {isPlayingPreview ? '⏸' : '▶'}
              </button>
              <audio
                ref={audioPreviewRef}
                src={audioUrl}
                onEnded={() => setIsPlayingPreview(false)}
                style={{ display: 'none' }}
              />
              <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                Preview Note ({formatTime(recordingTime)})
              </span>
            </div>

            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                onClick={clearRecording}
                disabled={isUploading}
                title="Discard audio"
                style={{
                  padding: '6px 10px',
                  backgroundColor: 'transparent',
                  color: 'var(--badge-error-text)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '6px',
                  fontSize: '0.75rem',
                  cursor: 'pointer'
                }}
              >
                Discard
              </button>
              <button
                onClick={handleSend}
                disabled={isUploading}
                style={{
                  padding: '6px 14px',
                  backgroundColor: 'var(--accent-color)',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  cursor: isUploading ? 'not-allowed' : 'pointer',
                  opacity: isUploading ? 0.7 : 1,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                {isUploading ? (
                  <span>Sending...</span>
                ) : (
                  <>
                    <span>📤</span>
                    <span>Send Voice Note</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Default Idle State */}
      {!isRecording && !audioBlob && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px'
          }}
        >
          <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            Record voice message to send asynchronously
          </span>
          <button
            onClick={startRecording}
            style={{
              padding: '7px 14px',
              backgroundColor: 'var(--bg-secondary)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-color)',
              borderRadius: '20px',
              fontSize: '0.8rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--accent-color)';
              e.currentTarget.style.color = 'var(--accent-color)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--border-color)';
              e.currentTarget.style.color = 'var(--text-primary)';
            }}
          >
            <span>🎙️</span>
            <span>Record Voice</span>
          </button>
        </div>
      )}

      {recorderError && (
        <div style={{ marginTop: '8px', fontSize: '0.75rem', color: 'var(--badge-error-text)' }}>
          ⚠️ {recorderError}
        </div>
      )}
    </div>
  );
}
